import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import {
  APP_VERSION,
  APP_RELEASE_DATE,
  APP_CHANGELOG,
  DEFAULT_GITHUB_REPO,
  UpdateManifest,
  compareVersions,
  normalizeRemoteManifest,
  parseGitHubRepoSlug,
} from '../version';

export interface CurrentVersionInfo {
  version: string;
  releaseDate: string;
  changelog: string[];
}

export function resolveCurrentVersionInfo(baseDir: string = process.cwd()): CurrentVersionInfo {
  const candidates = [
    path.join(baseDir, 'dist', 'version.json'),
    path.join(baseDir, 'app', 'version.json'),
    path.join(baseDir, 'phien-ban-may-tinh', 'app', 'version.json'),
    path.join(baseDir, 'phien-ban-web', 'static', 'version.json'),
    path.join(baseDir, 'public', 'version.json'),
  ];

  let bestVersion = APP_VERSION;
  let releaseDate = APP_RELEASE_DATE;
  let changelog = APP_CHANGELOG;

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const manifest = normalizeRemoteManifest(raw);
      if (manifest && compareVersions(manifest.version, bestVersion) >= 0) {
        bestVersion = manifest.version;
        if (manifest.releaseDate) releaseDate = manifest.releaseDate;
        if (manifest.notes && manifest.notes.length > 0) changelog = manifest.notes;
      }
    } catch {
      // Ignore malformed local version.json
    }
  }

  return {
    version: bestVersion,
    releaseDate,
    changelog,
  };
}

export function resolveEffectiveUpdateSource(rawUrl?: string, baseDir: string = process.cwd()): string {
  const candidates = [
    rawUrl,
    process.env.GITHUB_UPDATE_REPO,
    process.env.UPDATE_MANIFEST_URL,
    DEFAULT_GITHUB_REPO,
  ];

  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) {
      return c.trim();
    }
  }

  // Tự động nhận diện nếu thư mục dự án đã gắn Git remote origin
  try {
    const gitDir = path.join(baseDir, '.git');
    if (fs.existsSync(gitDir)) {
      const originUrl = execFileSync('git', ['remote', 'get-url', 'origin'], {
        cwd: baseDir,
        encoding: 'utf8',
        timeout: 3000,
      }).trim();
      if (originUrl) return originUrl;
    }
  } catch {
    // Không phải git repo hoặc chưa có remote origin
  }

  return '';
}

export function normalizeManifestUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  const slug = parseGitHubRepoSlug(trimmed);
  if (slug && /^https?:\/\/(?:www\.)?github\.com\//i.test(trimmed)) {
    return `https://api.github.com/repos/${slug}/releases/latest`;
  }
  if (slug && !/^https?:\/\//i.test(trimmed)) {
    return `https://api.github.com/repos/${slug}/releases/latest`;
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Link kiểm tra cập nhật phải bắt đầu bằng http:// hoặc https:// hoặc dạng owner/repo trên GitHub.');
  }

  return trimmed;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<any | null> {
  try {
    const sep = url.includes('?') ? '&' : '?';
    const resp = await fetch(`${url}${sep}_t=${Date.now()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PhanMemTaoMaTran-Updater/1.2',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

export async function fetchGitHubRepoLatestUpdate(repoInput: string): Promise<{ manifest: UpdateManifest; resolvedUrl: string }> {
  const slug = parseGitHubRepoSlug(repoInput);
  if (!slug) {
    throw new Error('Định dạng kho lưu trữ GitHub không hợp lệ.');
  }

  let bestManifest: UpdateManifest | null = null;
  let bestUrl = `https://github.com/${slug}`;

  // 1. Ưu tiên kiểm tra GitHub Releases API (nếu tác giả tạo Release)
  const releaseApiUrl = `https://api.github.com/repos/${slug}/releases/latest`;
  const releaseRaw = await fetchJsonWithTimeout(releaseApiUrl, 10000);
  const releaseManifest = normalizeRemoteManifest(releaseRaw);
  if (releaseManifest) {
    bestManifest = releaseManifest;
    bestUrl = releaseApiUrl;
  }

  // 2. Đồng thời kiểm tra nhánh main / master (trường hợp tác giả push code trực tiếp lên GitHub không qua Release tag)
  const branches = ['main', 'master'];
  const filePaths = ['public/version.json', 'phien-ban-may-tinh/app/version.json', 'phien-ban-web/static/version.json', 'version.json'];

  for (const branch of branches) {
    let foundOnBranch = false;
    for (const fp of filePaths) {
      const rawUrl = `https://raw.githubusercontent.com/${slug}/${branch}/${fp}`;
      const rawJson = await fetchJsonWithTimeout(rawUrl, 8000);
      const branchManifest = normalizeRemoteManifest(rawJson);
      if (branchManifest) {
        foundOnBranch = true;
        const enriched: UpdateManifest = {
          ...branchManifest,
          packageZipUrl:
            branchManifest.packageZipUrl ||
            `https://codeload.github.com/${slug}/zip/refs/heads/${branch}`,
          downloadUrl: branchManifest.downloadUrl || `https://github.com/${slug}`,
          webUrl: branchManifest.webUrl || `https://github.com/${slug}`,
        };
        if (!bestManifest || compareVersions(enriched.version, bestManifest.version) > 0) {
          bestManifest = enriched;
          bestUrl = rawUrl;
        }
        break;
      }
    }
    if (foundOnBranch) break;
  }

  if (!bestManifest) {
    throw new Error(
      `Không tìm thấy bản phát hành (GitHub Release hoặc file public/version.json) tại kho GitHub "${slug}". Vui lòng kiểm tra kho có công khai (Public) không.`
    );
  }

  return { manifest: bestManifest, resolvedUrl: bestUrl };
}

export async function fetchRemoteUpdateManifest(rawUrl: string): Promise<{ manifest: UpdateManifest; resolvedUrl: string }> {
  const trimmed = String(rawUrl || '').trim();
  const isBareOrRepoGithub =
    Boolean(parseGitHubRepoSlug(trimmed)) &&
    (!/^https?:\/\//i.test(trimmed) ||
      /^https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/i.test(trimmed));

  if (isBareOrRepoGithub) {
    return fetchGitHubRepoLatestUpdate(trimmed);
  }

  const resolvedUrl = normalizeManifestUrl(trimmed);
  const sep = resolvedUrl.includes('?') ? '&' : '?';
  const fetchUrl = `${resolvedUrl}${sep}_t=${Date.now()}`;

  const response = await fetch(fetchUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'PhanMemTaoMaTran-Updater/1.2',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error(`Không tải được thông tin phiên bản từ máy chủ (HTTP ${response.status}).`);
  }

  const json = await response.json();
  const manifest = normalizeRemoteManifest(json);
  if (!manifest) {
    throw new Error('Tệp thông tin cập nhật không đúng định dạng version.json hoặc GitHub Release.');
  }

  return { manifest, resolvedUrl };
}

function findExtractedBundleRoot(extractDir: string): { webRoot: string; serverCjsPath?: string; newVersion?: string } {
  const directCandidates = [
    extractDir,
    path.join(extractDir, 'dist'),
    path.join(extractDir, 'app'),
    path.join(extractDir, 'static'),
    path.join(extractDir, 'phien-ban-may-tinh', 'app'),
    path.join(extractDir, 'phien-ban-web', 'static'),
  ];

  // Cũng kiểm tra 1 cấp thư mục con (trường hợp nén cả thư mục gốc vào file .zip)
  try {
    for (const entry of fs.readdirSync(extractDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const sub = path.join(extractDir, entry.name);
        directCandidates.push(
          sub,
          path.join(sub, 'dist'),
          path.join(sub, 'app'),
          path.join(sub, 'static'),
          path.join(sub, 'phien-ban-may-tinh', 'app'),
          path.join(sub, 'phien-ban-web', 'static')
        );
      }
    }
  } catch {
    // Ignore readdir error
  }

  const webRoot = directCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  if (!webRoot) {
    throw new Error('Gói cập nhật .zip không hợp lệ (không tìm thấy file index.html của phần mềm).');
  }

  const serverCandidates = [
    path.join(webRoot, 'server.cjs'),
    path.join(path.dirname(webRoot), 'server.cjs'),
    path.join(path.dirname(webRoot), 'dist', 'server.cjs'),
    path.join(extractDir, 'server.cjs'),
    path.join(extractDir, 'dist', 'server.cjs'),
  ];
  const serverCjsPath = serverCandidates.find((p) => fs.existsSync(p));

  let newVersion: string | undefined;
  const verCandidates = [
    path.join(webRoot, 'version.json'),
    path.join(extractDir, 'version.json'),
  ];
  for (const vp of verCandidates) {
    try {
      if (fs.existsSync(vp)) {
        const parsed = normalizeRemoteManifest(JSON.parse(fs.readFileSync(vp, 'utf8')));
        if (parsed?.version) {
          newVersion = parsed.version;
          break;
        }
      }
    } catch {
      // Ignore
    }
  }

  return { webRoot, serverCjsPath, newVersion };
}

function copyDirRecursiveSync(src: string, dest: string) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursiveSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function removeStaleHashedAssets(assetsDir: string) {
  if (!fs.existsSync(assetsDir)) return;
  const stalePrefixes = ['index-', 'pdfClientExtractor-', 'pdf.worker.min-', 'coffee-qr-'];
  for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
    if (entry.isFile() && stalePrefixes.some((prefix) => entry.name.startsWith(prefix))) {
      try {
        fs.unlinkSync(path.join(assetsDir, entry.name));
      } catch {
        // Ignore locked file
      }
    }
  }
}

export function applyUpdateFromZipBuffer(
  zipBuffer: Buffer,
  baseDir: string = process.cwd()
): { updatedTargets: string[]; newVersion?: string } {
  if (!zipBuffer || zipBuffer.length < 22 || zipBuffer[0] !== 0x50 || zipBuffer[1] !== 0x4b) {
    throw new Error('Tệp tải lên không phải định dạng nén .zip hợp lệ.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'matrix-update-'));
  const zipPath = path.join(tmpDir, 'update.zip');
  const extractDir = path.join(tmpDir, 'extracted');

  try {
    fs.writeFileSync(zipPath, zipBuffer);
    fs.mkdirSync(extractDir, { recursive: true });

    if (process.platform === 'win32') {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          'Expand-Archive -LiteralPath $env:MATRIX_UPD_ZIP -DestinationPath $env:MATRIX_UPD_DEST -Force',
        ],
        {
          env: {
            ...process.env,
            MATRIX_UPD_ZIP: zipPath,
            MATRIX_UPD_DEST: extractDir,
          },
          timeout: 60000,
        }
      );
    } else {
      execFileSync('unzip', ['-oq', zipPath, '-d', extractDir], { timeout: 60000 });
    }

    const { webRoot, serverCjsPath, newVersion } = findExtractedBundleRoot(extractDir);
    const targetDirs = [
      path.join(baseDir, 'dist'),
      path.join(baseDir, 'phien-ban-web', 'static'),
      path.join(baseDir, 'phien-ban-may-tinh', 'app'),
      path.join(baseDir, 'app'),
    ].filter((dir, idx, arr) => arr.indexOf(dir) === idx && fs.existsSync(dir));

    if (targetDirs.length === 0) {
      const fallbackDist = path.join(baseDir, 'dist');
      fs.mkdirSync(fallbackDist, { recursive: true });
      targetDirs.push(fallbackDist);
    }

    const updatedTargets: string[] = [];
    for (const target of targetDirs) {
      removeStaleHashedAssets(path.join(target, 'assets'));
      fs.copyFileSync(path.join(webRoot, 'index.html'), path.join(target, 'index.html'));
      if (fs.existsSync(path.join(webRoot, 'version.json'))) {
        fs.copyFileSync(path.join(webRoot, 'version.json'), path.join(target, 'version.json'));
      }
      const srcAssets = path.join(webRoot, 'assets');
      if (fs.existsSync(srcAssets)) {
        copyDirRecursiveSync(srcAssets, path.join(target, 'assets'));
      }
      updatedTargets.push(path.relative(baseDir, target) || target);
    }

    if (serverCjsPath) {
      const serverTargets = [
        fs.existsSync(path.join(baseDir, 'dist')) ? path.join(baseDir, 'dist', 'server.cjs') : '',
        fs.existsSync(path.join(baseDir, 'server.cjs')) ? path.join(baseDir, 'server.cjs') : '',
      ].filter(Boolean);

      for (const st of serverTargets) {
        try {
          fs.copyFileSync(serverCjsPath, st);
        } catch {
          // server.cjs may be locked while running in Windows; UI assets still updated immediately
        }
      }
    }

    return { updatedTargets, newVersion };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }
}

export async function downloadAndApplyZipUpdate(packageZipUrl: string, baseDir: string = process.cwd()) {
  if (!/^https?:\/\//i.test(packageZipUrl)) {
    throw new Error('Link tải gói cập nhật .zip phải bắt đầu bằng http:// hoặc https://');
  }
  const resp = await fetch(packageZipUrl, {
    method: 'GET',
    headers: { 'User-Agent': 'PhanMemTaoMaTran-Updater/1.2' },
    signal: AbortSignal.timeout(120000),
  });
  if (!resp.ok) {
    throw new Error(`Không tải được gói cập nhật (HTTP ${resp.status}).`);
  }
  const arrayBuf = await resp.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  if (buf.length > 150 * 1024 * 1024) {
    throw new Error('Gói cập nhật vượt quá giới hạn 150MB.');
  }
  return applyUpdateFromZipBuffer(buf, baseDir);
}
