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
                    "Khong tim thay thu muc 'app\\index.html'.\nVui long giu nguyen thu muc 'app' ben canh file PhanMemTaoMaTran.exe.",
                    "Phan mem Tao Ma Tran & De Kiem Tra",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return;
            }

            string profileDir = ResolveWritableProfileDir(baseDir);
            try
            {
                Directory.CreateDirectory(profileDir);
                ClearStaleHttpCache(profileDir);
            }
            catch { }

            int port = GetFreeTcpPort(3895);
            string cacheBuster = DateTime.UtcNow.Ticks.ToString();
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

            string browserPath = FindChromiumBrowser();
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
                return Path.Combine(localApp, "PhanMemTaoMaTran", "data", "browser-profile");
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
                psi.EnvironmentVariables["PORT"] = port.ToString();
                psi.EnvironmentVariables["NODE_ENV"] = "production";
                psi.EnvironmentVariables["NODE_PATH"] = Path.Combine(workDir, "node_modules");

                _nodeServerProc = Process.Start(psi);
                if (_nodeServerProc == null) return false;

                string healthUrl = "http://127.0.0.1:" + port + "/api/health";
                for (int i = 0; i < 60; i++)
                {
                    if (_nodeServerProc.HasExited)
                    {
                        _nodeServerProc = null;
                        return false;
                    }
                    try
                    {
                        HttpWebRequest req = (HttpWebRequest)WebRequest.Create(healthUrl);
                        req.Timeout = 400;
                        using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                        {
                            if (resp.StatusCode == HttpStatusCode.OK)
                            {
                                return true;
                            }
                        }
                    }
                    catch { }
                    Thread.Sleep(250);
                }

                try { if (!_nodeServerProc.HasExited) _nodeServerProc.Kill(); } catch { }
                _nodeServerProc = null;
                return false;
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

        private static void ClearStaleHttpCache(string profileDir)
        {
            // Chi xoa HTTP cache & Code Cache de cap nhat giao dien/JS moi ngay lap tuc;
            // KHONG xoa Local Storage / IndexedDB de giu nguyen bai lam & API key cua giao vien.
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
            tray.Text = "Phan mem Tao Ma Tran & De Kiem Tra";
            tray.Visible = true;

            ContextMenu menu = new ContextMenu();
            menu.MenuItems.Add("Mo cua so phan mem", delegate {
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

            tray.ShowBalloonTip(3000, "Phan mem dang chay", "Dang chay tai " + url + ". Nhan chuot phai vao bieu tuong khay he thong de thoat.", ToolTipIcon.Info);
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
