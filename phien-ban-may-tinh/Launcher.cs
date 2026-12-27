using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace PhanMemTaoMaTranDesktop
{
    static class Program
    {
        private static HttpListener _listener;
        private static Process _nodeServerProc;
        private static string _appRoot;
        private static volatile bool _running = true;

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            _appRoot = Path.Combine(baseDir, "app");
            if (!Directory.Exists(_appRoot) || !File.Exists(Path.Combine(_appRoot, "index.html")))
            {
                MessageBox.Show(
                    "Khong tim thay thu muc 'app\\index.html'.\nVui long giu nguyen thu muc 'app' ben canh file BHT_MATRIX.exe.",
                    "BHT MATRIX",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return;
            }

            string browserPath = FindChromiumBrowser();
            string profileDir = ResolveWritableProfileDir(baseDir);
            try
            {
                Directory.CreateDirectory(profileDir);
                ClearStaleHttpCacheIfVersionChanged(profileDir, baseDir);
            }
            catch { }

            int port = GetFreeTcpPort(3895);
            string cacheBuster = ResolveAppCacheTag(baseDir);
            string baseUrl = "http://127.0.0.1:" + port + "/";
            string launchUrl = baseUrl + "?v=" + cacheBuster;

            // Uu tien khoi dong full-stack backend Node.js (dist\server.cjs) neu may co Node.js
            // De ho tro day du doc PDF sach giao khoa, tim/tao anh va .env API Key;
            // neu khong co Node.js se tu dong dung HttpListener cuc bo (chay doc lap 100%).
            bool usingNodeBackend = TryStartNodeBackend(baseDir, port);

            if (!usingNodeBackend)
            {
                try
                {
                    _listener = new HttpListener();
                    _listener.Prefixes.Add(baseUrl);
                    _listener.Start();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        "Khong the khoi dong may chu cuc bo tren cong " + port + ".\nChi tiet: " + ex.Message,
                        "Loi khoi dong",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                Thread serverThread = new Thread(ServeLoop);
                serverThread.IsBackground = true;
                serverThread.Start();
            }

            if (!string.IsNullOrEmpty(browserPath))
            {
                Process proc = null;
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = browserPath;
                    psi.Arguments = string.Format(
                        "--app=\"{0}\" --window-size=1280,820 --user-data-dir=\"{1}\" --no-first-run --no-default-browser-check --disable-features=TranslateUI",
                        launchUrl,
                        profileDir
                    );
                    psi.UseShellExecute = false;
                    proc = Process.Start(psi);
                }
                catch
                {
                    proc = null;
                }

                if (proc != null)
                {
                    DateTime startTime = DateTime.UtcNow;
                    proc.WaitForExit();
                    double elapsed = (DateTime.UtcNow - startTime).TotalSeconds;
                    if (elapsed >= 3.0)
                    {
                        StopServer();
                        return;
                    }
                }
            }
            else
            {
                try
                {
                    Process.Start(new ProcessStartInfo(launchUrl) { UseShellExecute = true });
                }
                catch { }
            }

            // Fallback tray icon if browser handed off quickly or opened default browser
            RunTrayHost(launchUrl);
            StopServer();
        }

        private static string ResolveWritableProfileDir(string baseDir)
        {
            string localProfile = Path.Combine(baseDir, "data", "browser-profile");
            try
            {
                string testDir = Path.Combine(baseDir, "data");
                Directory.CreateDirectory(testDir);
                string probeFile = Path.Combine(testDir, ".write_test_" + Guid.NewGuid().ToString("N"));
                File.WriteAllText(probeFile, "ok");
                File.Delete(probeFile);
                return localProfile;
            }
            catch
            {
                string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                return Path.Combine(localApp, "BHT_MATRIX", "data", "browser-profile");
            }
        }

        private static bool TryStartNodeBackend(string baseDir, int port)
        {
            try
            {
                string nodeExe = FindNodeExecutable(baseDir);
                if (string.IsNullOrEmpty(nodeExe)) return false;

                string parentDir = Directory.GetParent(baseDir.TrimEnd(Path.DirectorySeparatorChar)) != null
                    ? Directory.GetParent(baseDir.TrimEnd(Path.DirectorySeparatorChar)).FullName
                    : baseDir;

                string serverCjs = null;
                string workDir = baseDir;

                string localServer = Path.Combine(baseDir, "server.cjs");
                string localDistServer = Path.Combine(baseDir, "dist", "server.cjs");
                string localModules = Path.Combine(baseDir, "node_modules");
                string workspaceServer = Path.Combine(parentDir, "dist", "server.cjs");
                string workspaceModules = Path.Combine(parentDir, "node_modules");

                if (File.Exists(localServer) && Directory.Exists(localModules))
                {
                    serverCjs = localServer;
                    workDir = baseDir;
                }
                else if (File.Exists(localDistServer) && Directory.Exists(localModules))
                {
                    serverCjs = localDistServer;
                    workDir = baseDir;
                }
                else if (File.Exists(workspaceServer) && Directory.Exists(workspaceModules))
                {
                    serverCjs = workspaceServer;
                    workDir = parentDir;
                }

                if (string.IsNullOrEmpty(serverCjs)) return false;

                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = nodeExe;
                psi.Arguments = "\"" + serverCjs + "\"";
                psi.WorkingDirectory = workDir;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.EnvironmentVariables["PORT"] = port.ToString();
                psi.EnvironmentVariables["NODE_ENV"] = "production";
                psi.EnvironmentVariables["NODE_PATH"] = Path.Combine(workDir, "node_modules");

                ManualResetEvent readySignal = new ManualResetEvent(false);
                _nodeServerProc = new Process();
                _nodeServerProc.StartInfo = psi;
                _nodeServerProc.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
                {
                    if (!string.IsNullOrEmpty(e.Data) &&
                        (e.Data.IndexOf("BHT_READY:", StringComparison.OrdinalIgnoreCase) >= 0 ||
                         e.Data.IndexOf("Server listening", StringComparison.OrdinalIgnoreCase) >= 0))
                    {
                        try { readySignal.Set(); } catch { }
                    }
                };
                _nodeServerProc.ErrorDataReceived += delegate { };

                if (!_nodeServerProc.Start())
                {
                    _nodeServerProc = null;
                    readySignal.Close();
                    return false;
                }
                _nodeServerProc.BeginOutputReadLine();
                _nodeServerProc.BeginErrorReadLine();

                // Cho toi da 8 giay, kiem tra tin hieu BHT_READY (0ms do tre) hoac port mo nhanh moi 35ms
                DateTime deadline = DateTime.UtcNow.AddSeconds(8);
                while (DateTime.UtcNow < deadline)
                {
                    if (_nodeServerProc.HasExited)
                    {
                        _nodeServerProc = null;
                        readySignal.Close();
                        return false;
                    }
                    if (readySignal.WaitOne(35))
                    {
                        readySignal.Close();
                        return true;
                    }
                    if (IsLocalPortOpen(port))
                    {
                        readySignal.Close();
                        return true;
                    }
                }
                readySignal.Close();

                try { if (!_nodeServerProc.HasExited) _nodeServerProc.Kill(); } catch { }
                _nodeServerProc = null;
                return false;
            }
            catch
            {
                return false;
            }
        }

        private static bool IsLocalPortOpen(int port)
        {
            try
            {
                using (TcpClient client = new TcpClient())
                {
                    IAsyncResult ar = client.BeginConnect(IPAddress.Loopback, port, null, null);
                    bool ok = ar.AsyncWaitHandle.WaitOne(20);
                    if (ok && client.Connected)
                    {
                        client.EndConnect(ar);
                        return true;
                    }
                    return false;
                }
            }
            catch
            {
                return false;
            }
        }

        private static string FindNodeExecutable(string baseDir)
        {
            string[] bundledCandidates = new string[]
            {
                Path.Combine(baseDir, "node", "node.exe"),
                Path.Combine(baseDir, "node.exe")
            };
            foreach (string c in bundledCandidates)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
            }

            string progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string progFilesX86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? progFiles;
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new string[]
            {
                Path.Combine(progFiles, "nodejs", "node.exe"),
                Path.Combine(progFilesX86, "nodejs", "node.exe"),
                Path.Combine(localApp, "Programs", "nodejs", "node.exe")
            };
            foreach (string c in candidates)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
            }
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(';'))
            {
                try
                {
                    string candidate = Path.Combine(dir.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }
            return null;
        }

        private static string ResolveAppCacheTag(string baseDir)
        {
            try
            {
                string verPath = Path.Combine(baseDir, "app", "version.json");
                string htmlPath = Path.Combine(baseDir, "app", "index.html");
                string tag = "";
                if (File.Exists(verPath))
                {
                    tag += File.GetLastWriteTimeUtc(verPath).Ticks.ToString();
                }
                if (File.Exists(htmlPath))
                {
                    tag += "_" + File.GetLastWriteTimeUtc(htmlPath).Ticks.ToString();
                }
                if (!string.IsNullOrEmpty(tag)) return tag;
            }
            catch { }
            return "1";
        }

        private static void ClearStaleHttpCacheIfVersionChanged(string profileDir, string baseDir)
        {
            // Chi xoa cache khi phien ban / index.html thay doi sau khi cap nhat;
            // giu nguyen Code Cache giup trinh duyet khoi dong va bien dich JS nhanh hon nhieu lan.
            string markerPath = Path.Combine(profileDir, ".bht_cache_tag");
            string currentTag = ResolveAppCacheTag(baseDir);
            try
            {
                if (File.Exists(markerPath))
                {
                    string prevTag = File.ReadAllText(markerPath, Encoding.UTF8).Trim();
                    if (string.Equals(prevTag, currentTag, StringComparison.Ordinal))
                    {
                        return;
                    }
                }
            }
            catch { }

            string[] dirsToClear = new string[]
            {
                Path.Combine(profileDir, "Default", "Cache"),
                Path.Combine(profileDir, "Default", "Code Cache")
            };
            foreach (string d in dirsToClear)
            {
                try
                {
                    if (Directory.Exists(d)) Directory.Delete(d, true);
                }
                catch { }
            }

            try
            {
                File.WriteAllText(markerPath, currentTag, Encoding.UTF8);
            }
            catch { }
        }

        private static void RunTrayHost(string url)
        {
            NotifyIcon tray = new NotifyIcon();
            try
            {
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
            }
            catch
            {
                tray.Icon = SystemIcons.Application;
            }
            tray.Text = "BHT MATRIX";
            tray.Visible = true;

            ContextMenu menu = new ContextMenu();
            menu.MenuItems.Add("Mo cua so BHT MATRIX", delegate {
                try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
            });
            menu.MenuItems.Add("Thoat ung dung", delegate {
                tray.Visible = false;
                Application.Exit();
            });
            tray.ContextMenu = menu;
            tray.DoubleClick += delegate {
                try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
            };

            tray.ShowBalloonTip(3000, "BHT MATRIX dang chay", "Dang chay tai " + url + ". Nhan chuot phai vao bieu tuong khay he thong de thoat.", ToolTipIcon.Info);
            Application.Run();
            tray.Dispose();
        }

        private static int GetFreeTcpPort(int preferredStart)
        {
            for (int candidate = preferredStart; candidate < preferredStart + 40; candidate++)
            {
                try
                {
                    TcpListener probe = new TcpListener(IPAddress.Loopback, candidate);
                    probe.Start();
                    probe.Stop();
                    return candidate;
                }
                catch { }
            }
            TcpListener l = new TcpListener(IPAddress.Loopback, 0);
            l.Start();
            int port = ((IPEndPoint)l.LocalEndpoint).Port;
            l.Stop();
            return port;
        }

        private static void StopServer()
        {
            _running = false;
            try
            {
                if (_nodeServerProc != null && !_nodeServerProc.HasExited)
                {
                    _nodeServerProc.Kill();
                }
            }
            catch { }
            try
            {
                if (_listener != null && _listener.IsListening)
                {
                    _listener.Stop();
                    _listener.Close();
                }
            }
            catch { }
        }

        private static void ServeLoop()
        {
            while (_running && _listener != null && _listener.IsListening)
            {
                try
                {
                    HttpListenerContext ctx = _listener.GetContext();
                    ThreadPool.QueueUserWorkItem(delegate(object state) {
                        HandleRequest((HttpListenerContext)state);
                    }, ctx);
                }
                catch
                {
                    if (!_running) break;
                }
            }
        }

        private static void HandleRequest(HttpListenerContext ctx)
        {
            try
            {
                string rawPath = ctx.Request.Url.AbsolutePath;
                if (string.IsNullOrEmpty(rawPath) || rawPath == "/")
                {
                    rawPath = "/index.html";
                }

                string relPath = rawPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                string fullPath = Path.GetFullPath(Path.Combine(_appRoot, relPath));
                string rootFull = Path.GetFullPath(_appRoot);

                if (!fullPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
                {
                    fullPath = Path.Combine(_appRoot, "index.html");
                }

                byte[] bytes = File.ReadAllBytes(fullPath);
                ctx.Response.ContentType = GetMimeType(Path.GetExtension(fullPath));
                ctx.Response.ContentLength64 = bytes.Length;
                ctx.Response.Headers.Add("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
                ctx.Response.Headers.Add("Pragma", "no-cache");
                ctx.Response.Headers.Add("Expires", "0");
                ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
                ctx.Response.OutputStream.Close();
            }
            catch
            {
                try { ctx.Response.StatusCode = 500; ctx.Response.Close(); } catch { }
            }
        }

        private static string GetMimeType(string ext)
        {
            if (string.IsNullOrEmpty(ext)) return "application/octet-stream";
            switch (ext.ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".htm": return "text/html; charset=utf-8";
                case ".js":
                case ".mjs": return "application/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".gif": return "image/gif";
                case ".ico": return "image/x-icon";
                case ".woff": return "font/woff";
                case ".woff2": return "font/woff2";
                case ".ttf": return "font/ttf";
                case ".pdf": return "application/pdf";
                default: return "application/octet-stream";
            }
        }

        private static string FindChromiumBrowser()
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string progFilesX86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? progFiles;

            string[] candidates = new string[]
            {
                Path.Combine(progFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(progFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(progFiles, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(progFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(localAppData, "Microsoft", "Edge", "Application", "msedge.exe")
            };

            foreach (string path in candidates)
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path))
                {
                    return path;
                }
            }

            string[] regKeys = new string[]
            {
                @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe",
                @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe"
            };
            foreach (string rk in regKeys)
            {
                try
                {
                    using (RegistryKey key = Registry.LocalMachine.OpenSubKey(rk))
                    {
                        if (key != null)
                        {
                            object val = key.GetValue("");
                            if (val != null && File.Exists(val.ToString()))
                                return val.ToString();
                        }
                    }
                }
                catch { }
            }

            return null;
        }
    }
}
