using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace PhanMemTaoMaTranSetup
{
    static class InstallerProgram
    {
        public const string AppVersion = "1.2.13";
        public const string AppTitle = "BHT MATRIX";
        public const string ResourceName = "PhanMemTaoMaTran.payload.zip";
        public const string UninstallRegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\BHT_MATRIX";

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string silentDir = null;
            bool silent = false;
            bool silentShortcuts = false;
            foreach (string arg in args)
            {
                if (string.Equals(arg, "/S", StringComparison.OrdinalIgnoreCase))
                {
                    silent = true;
                }
                else if (string.Equals(arg, "/SHORTCUTS", StringComparison.OrdinalIgnoreCase))
                {
                    silentShortcuts = true;
                }
                else if (arg.StartsWith("/D=", StringComparison.OrdinalIgnoreCase))
                {
                    silentDir = arg.Substring(3).Trim('"');
                }
            }

            if (silent)
            {
                string target = string.IsNullOrEmpty(silentDir) ? GetDefaultInstallDir() : silentDir;
                InstallFiles(target, silentShortcuts, silentShortcuts, null);
                return;
            }

            Application.Run(new SetupForm());
        }

        public static string GetDefaultInstallDir()
        {
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(localApp, "BHT_MATRIX");
        }

        private static void MigrateLegacyDataIfNeeded(string installDir)
        {
            try
            {
                string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string legacyDir = Path.Combine(localApp, "PhanMemTaoMaTran");
                if (!Directory.Exists(legacyDir)) return;

                string targetData = Path.Combine(installDir, "data");
                string legacyData = Path.Combine(legacyDir, "data");
                if (!Directory.Exists(targetData) && Directory.Exists(legacyData))
                {
                    CopyDirSimple(legacyData, targetData);
                }
                string legacyEnv = Path.Combine(legacyDir, ".env");
                string targetEnv = Path.Combine(installDir, ".env");
                if (!File.Exists(targetEnv) && File.Exists(legacyEnv))
                {
                    File.Copy(legacyEnv, targetEnv, false);
                }
            }
            catch { }
        }

        private static void CopyDirSimple(string src, string dest)
        {
            Directory.CreateDirectory(dest);
            foreach (string f in Directory.GetFiles(src))
            {
                File.Copy(f, Path.Combine(dest, Path.GetFileName(f)), false);
            }
            foreach (string d in Directory.GetDirectories(src))
            {
                CopyDirSimple(d, Path.Combine(dest, Path.GetFileName(d)));
            }
        }

        public static void InstallFiles(
            string installDir,
            bool createDesktopShortcut,
            bool createStartMenuShortcut,
            Action<int, string> onProgress)
        {
            StopProcessesInDirectory(installDir);
            Directory.CreateDirectory(installDir);
            MigrateLegacyDataIfNeeded(installDir);

            long totalExtractedBytes = 0;
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream resStream = asm.GetManifestResourceStream(ResourceName))
            {
                if (resStream == null)
                {
                    throw new InvalidOperationException("Khong tim thay goi du lieu cai dat ben trong file setup.");
                }

                using (ZipArchive archive = new ZipArchive(resStream, ZipArchiveMode.Read))
                {
                    int total = archive.Entries.Count;
                    int count = 0;

                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        count++;
                        string relPath = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                        string destPath = Path.GetFullPath(Path.Combine(installDir, relPath));
                        string rootFull = Path.GetFullPath(installDir);

                        if (!destPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                        {
                            continue;
                        }

                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(destPath);
                        }
                        else
                        {
                            // Bao toan du lieu nguoi dung & .env khi cai de/nang cap
                            bool isUserProtected =
                                relPath.StartsWith("data" + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(relPath, ".env", StringComparison.OrdinalIgnoreCase);
                            if (isUserProtected && File.Exists(destPath))
                            {
                                continue;
                            }

                            string parent = Path.GetDirectoryName(destPath);
                            if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);

                            using (Stream inStream = entry.Open())
                            using (FileStream outStream = File.Create(destPath))
                            {
                                inStream.CopyTo(outStream);
                            }
                            totalExtractedBytes += entry.Length;
                        }

                        if (onProgress != null && (count % 15 == 0 || count == total))
                        {
                            int pct = Math.Min(95, Math.Max(1, (int)((count * 95L) / Math.Max(1, total))));
                            onProgress(pct, "Đang cài đặt: " + entry.Name);
                        }
                    }
                }
            }

            if (onProgress != null) onProgress(97, "Đang tạo lối tắt và đăng ký hệ thống...");

            string mainExe = Path.Combine(installDir, "BHT_MATRIX.exe");
            string guideTxt = Path.Combine(installDir, "HUONG_DAN_SU_DUNG.txt");
            string uninstallExe = Path.Combine(installDir, "Uninstall.exe");

            if (createDesktopShortcut && File.Exists(mainExe))
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                CreateShortcut(
                    Path.Combine(desktop, "BHT MATRIX.lnk"),
                    mainExe,
                    installDir,
                    "BHT MATRIX — Phần mềm Tạo Ma trận, Bản đặc tả & Đề kiểm tra (CT GDPT 2018)",
                    mainExe + ",0"
                );
            }

            if (createStartMenuShortcut && File.Exists(mainExe))
            {
                string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                string startFolder = Path.Combine(programs, "BHT MATRIX");
                Directory.CreateDirectory(startFolder);

                CreateShortcut(
                    Path.Combine(startFolder, "BHT MATRIX.lnk"),
                    mainExe,
                    installDir,
                    "Mở phần mềm BHT MATRIX",
                    mainExe + ",0"
                );

                if (File.Exists(guideTxt))
                {
                    CreateShortcut(
                        Path.Combine(startFolder, "Hướng dẫn sử dụng.lnk"),
                        guideTxt,
                        installDir,
                        "Hướng dẫn sử dụng BHT MATRIX",
                        null
                    );
                }

                if (File.Exists(uninstallExe))
                {
                    CreateShortcut(
                        Path.Combine(startFolder, "Gỡ cài đặt BHT MATRIX.lnk"),
                        uninstallExe,
                        installDir,
                        "Gỡ cài đặt phần mềm BHT MATRIX",
                        uninstallExe + ",0"
                    );
                }
            }

            RegisterUninstallEntry(installDir, mainExe, uninstallExe, totalExtractedBytes);
            RecordPersistentInstallAnchor();
            if (onProgress != null) onProgress(100, "Cài đặt hoàn tất!");
        }

        private static void RecordPersistentInstallAnchor()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\BHT_SystemData\MatrixCore"))
                {
                    if (key == null) return;
                    object existing = key.GetValue("FirstInstallMs");
                    if (existing == null || string.IsNullOrEmpty(existing.ToString()))
                    {
                        long ms = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
                        key.SetValue("FirstInstallMs", ms.ToString(), RegistryValueKind.String);
                    }
                }
            }
            catch { }
        }

        private static void RegisterUninstallEntry(string installDir, string mainExe, string uninstallExe, long sizeBytes)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallRegKey))
                {
                    if (key == null) return;
                    key.SetValue("DisplayName", "BHT MATRIX");
                    key.SetValue("DisplayVersion", AppVersion);
                    key.SetValue("Publisher", "BHT MATRIX • Bùi Hoàng Thuấn");
                    key.SetValue("InstallLocation", installDir);
                    key.SetValue("DisplayIcon", mainExe + ",0");
                    key.SetValue("UninstallString", "\"" + uninstallExe + "\"");
                    key.SetValue("QuietUninstallString", "\"" + uninstallExe + "\" /S");
                    key.SetValue("EstimatedSize", (int)Math.Max(1024, sizeBytes / 1024), RegistryValueKind.DWord);
                    key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                }
            }
            catch { }
        }

        [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
        private class ShellLink { }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
        private interface IShellLinkW
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, int fFlags);
            void GetIDList(out IntPtr ppidl);
            void SetIDList(IntPtr pidl);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
            void GetHotkey(out short pwHotkey);
            void SetHotkey(short wHotkey);
            void GetShowCmd(out int piShowCmd);
            void SetShowCmd(int iShowCmd);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
            void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, int dwReserved);
            void Resolve(IntPtr hwnd, int fFlags);
            void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
        }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010b-0000-0000-C000-000000000046")]
        private interface IPersistFile
        {
            void GetClassID(out Guid pClassID);
            [PreserveSig]
            int IsDirty();
            void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
            void Save([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, [MarshalAs(UnmanagedType.Bool)] bool fRemember);
            void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
            void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string ppszFileName);
        }

        private static void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string description, string iconLocation)
        {
            try
            {
                IShellLinkW link = (IShellLinkW)new ShellLink();
                link.SetPath(targetPath);
                if (!string.IsNullOrEmpty(workingDir))
                {
                    link.SetWorkingDirectory(workingDir);
                }
                if (!string.IsNullOrEmpty(description))
                {
                    link.SetDescription(description);
                }
                if (!string.IsNullOrEmpty(iconLocation))
                {
                    string iconPath = iconLocation;
                    int iconIdx = 0;
                    int comma = iconLocation.LastIndexOf(',');
                    if (comma > 0)
                    {
                        iconPath = iconLocation.Substring(0, comma);
                        int.TryParse(iconLocation.Substring(comma + 1), out iconIdx);
                    }
                    link.SetIconLocation(iconPath, iconIdx);
                }
                IPersistFile pf = (IPersistFile)link;
                pf.Save(shortcutPath, true);
            }
            catch { }
        }

        private static void StopProcessesInDirectory(string dir)
        {
            if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return;
            string normDir = Path.GetFullPath(dir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            string[] names = new string[] { "BHT_MATRIX", "PhanMemTaoMaTran", "node" };
            foreach (string n in names)
            {
                try
                {
                    foreach (Process p in Process.GetProcessesByName(n))
                    {
                        try
                        {
                            string exePath = p.MainModule != null ? p.MainModule.FileName : "";
                            if (!string.IsNullOrEmpty(exePath) &&
                                exePath.StartsWith(normDir, StringComparison.OrdinalIgnoreCase))
                            {
                                p.Kill();
                                p.WaitForExit(3000);
                            }
                        }
                        catch { }
                    }
                }
                catch { }
            }
        }
    }

    class SetupForm : Form
    {
        private TextBox _txtPath;
        private Button _btnBrowse;
        private CheckBox _chkDesktop;
        private CheckBox _chkStartMenu;
        private CheckBox _chkLaunchAfter;
        private ProgressBar _progress;
        private Label _lblStatus;
        private Button _btnInstall;
        private Button _btnCancel;
        private bool _isInstalling = false;
        private bool _isCompleted = false;

        public SetupForm()
        {
            this.Text = "Cài đặt BHT MATRIX (v" + InstallerProgram.AppVersion + ")";
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.ClientSize = new Size(560, 410);
            this.BackColor = Color.White;
            this.Font = new Font("Segoe UI", 9.5f);

            Icon appIcon = null;
            try { appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            if (appIcon != null) this.Icon = appIcon;

            // Header panel
            Panel header = new Panel();
            header.Dock = DockStyle.Top;
            header.Height = 82;
            header.BackColor = Color.FromArgb(37, 99, 235);

            if (appIcon != null)
            {
                PictureBox pic = new PictureBox();
                pic.Image = appIcon.ToBitmap();
                pic.SizeMode = PictureBoxSizeMode.Zoom;
                pic.Location = new Point(20, 17);
                pic.Size = new Size(48, 48);
                header.Controls.Add(pic);
            }

            Label lblHeaderTitle = new Label();
            lblHeaderTitle.Text = InstallerProgram.AppTitle;
            lblHeaderTitle.ForeColor = Color.White;
            lblHeaderTitle.Font = new Font("Segoe UI", 12.5f, FontStyle.Bold);
            lblHeaderTitle.Location = new Point(80, 16);
            lblHeaderTitle.Size = new Size(460, 28);

            Label lblHeaderSub = new Label();
            lblHeaderSub.Text = "Phiên bản " + InstallerProgram.AppVersion + " • Tạo Ma trận, Bản đặc tả & Đề kiểm tra (không cần Node.js)";
            lblHeaderSub.ForeColor = Color.FromArgb(219, 234, 254);
            lblHeaderSub.Font = new Font("Segoe UI", 9f);
            lblHeaderSub.Location = new Point(80, 46);
            lblHeaderSub.Size = new Size(460, 22);

            header.Controls.Add(lblHeaderTitle);
            header.Controls.Add(lblHeaderSub);

            // Summary box
            Label lblInfo = new Label();
            lblInfo.Text =
                "• Chạy cửa sổ ứng dụng độc lập, hỗ trợ trình chiếu F11 & phóng to 100% / 115% / 130%.\r\n" +
                "• Tích hợp sẵn máy chủ đọc PDF Sách giáo khoa (tối đa 300MB), tạo Ma trận & Đề kiểm tra.\r\n" +
                "• Không cần quyền Quản trị viên (Admin); dữ liệu cũ được giữ nguyên khi cài nâng cấp.";
            lblInfo.BackColor = Color.FromArgb(248, 250, 252);
            lblInfo.BorderStyle = BorderStyle.FixedSingle;
            lblInfo.Padding = new Padding(10, 8, 10, 8);
            lblInfo.Location = new Point(22, 98);
            lblInfo.Size = new Size(516, 72);

            // Install path
            Label lblDir = new Label();
            lblDir.Text = "Thư mục cài đặt:";
            lblDir.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            lblDir.Location = new Point(22, 184);
            lblDir.Size = new Size(200, 22);

            _txtPath = new TextBox();
            _txtPath.Text = InstallerProgram.GetDefaultInstallDir();
            _txtPath.Location = new Point(22, 208);
            _txtPath.Size = new Size(416, 26);

            _btnBrowse = new Button();
            _btnBrowse.Text = "Chọn...";
            _btnBrowse.Location = new Point(446, 207);
            _btnBrowse.Size = new Size(92, 27);
            _btnBrowse.Click += OnBrowseClick;

            // Checkboxes
            _chkDesktop = new CheckBox();
            _chkDesktop.Text = "Tạo biểu tượng ngoài màn hình chính (Desktop)";
            _chkDesktop.Checked = true;
            _chkDesktop.Location = new Point(24, 246);
            _chkDesktop.Size = new Size(420, 24);

            _chkStartMenu = new CheckBox();
            _chkStartMenu.Text = "Tạo lối tắt trong Start Menu (kèm Hướng dẫn & Gỡ cài đặt)";
            _chkStartMenu.Checked = true;
            _chkStartMenu.Location = new Point(24, 272);
            _chkStartMenu.Size = new Size(460, 24);

            _chkLaunchAfter = new CheckBox();
            _chkLaunchAfter.Text = "Mở phần mềm ngay sau khi cài đặt xong";
            _chkLaunchAfter.Checked = true;
            _chkLaunchAfter.Location = new Point(24, 298);
            _chkLaunchAfter.Size = new Size(420, 24);

            // Progress
            _lblStatus = new Label();
            _lblStatus.Text = "Sẵn sàng cài đặt.";
            _lblStatus.ForeColor = Color.FromArgb(71, 85, 105);
            _lblStatus.Location = new Point(22, 326);
            _lblStatus.Size = new Size(516, 20);

            _progress = new ProgressBar();
            _progress.Location = new Point(22, 348);
            _progress.Size = new Size(516, 12);
            _progress.Minimum = 0;
            _progress.Maximum = 100;

            // Buttons
            _btnInstall = new Button();
            _btnInstall.Text = "Cài đặt ngay";
            _btnInstall.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            _btnInstall.BackColor = Color.FromArgb(37, 99, 235);
            _btnInstall.ForeColor = Color.White;
            _btnInstall.FlatStyle = FlatStyle.Flat;
            _btnInstall.Location = new Point(316, 368);
            _btnInstall.Size = new Size(122, 32);
            _btnInstall.Click += OnInstallClick;

            _btnCancel = new Button();
            _btnCancel.Text = "Đóng";
            _btnCancel.Location = new Point(448, 368);
            _btnCancel.Size = new Size(90, 32);
            _btnCancel.Click += delegate { if (!_isInstalling) this.Close(); };

            this.Controls.Add(header);
            this.Controls.Add(lblInfo);
            this.Controls.Add(lblDir);
            this.Controls.Add(_txtPath);
            this.Controls.Add(_btnBrowse);
            this.Controls.Add(_chkDesktop);
            this.Controls.Add(_chkStartMenu);
            this.Controls.Add(_chkLaunchAfter);
            this.Controls.Add(_lblStatus);
            this.Controls.Add(_progress);
            this.Controls.Add(_btnInstall);
            this.Controls.Add(_btnCancel);
            this.AcceptButton = _btnInstall;
        }

        private void OnBrowseClick(object sender, EventArgs e)
        {
            using (FolderBrowserDialog fbd = new FolderBrowserDialog())
            {
                fbd.Description = "Chọn thư mục cài đặt BHT MATRIX:";
                fbd.SelectedPath = _txtPath.Text;
                if (fbd.ShowDialog() == DialogResult.OK)
                {
                    string selected = fbd.SelectedPath;
                    if (!selected.EndsWith("BHT_MATRIX", StringComparison.OrdinalIgnoreCase))
                    {
                        selected = Path.Combine(selected, "BHT_MATRIX");
                    }
                    _txtPath.Text = selected;
                }
            }
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            if (_isCompleted)
            {
                if (_chkLaunchAfter.Checked)
                {
                    LaunchInstalledApp(_txtPath.Text.Trim());
                }
                this.Close();
                return;
            }

            if (_isInstalling) return;

            string targetDir = _txtPath.Text.Trim();
            if (string.IsNullOrEmpty(targetDir))
            {
                MessageBox.Show("Vui lòng chọn thư mục cài đặt hợp lệ.", "Thông báo", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            bool desktop = _chkDesktop.Checked;
            bool startMenu = _chkStartMenu.Checked;

            _isInstalling = true;
            _btnInstall.Enabled = false;
            _btnCancel.Enabled = false;
            _btnBrowse.Enabled = false;
            _txtPath.Enabled = false;
            _chkDesktop.Enabled = false;
            _chkStartMenu.Enabled = false;
            _lblStatus.Text = "Đang chuẩn bị cài đặt...";

            Thread worker = new Thread(delegate()
            {
                try
                {
                    InstallerProgram.InstallFiles(targetDir, desktop, startMenu, delegate(int pct, string msg)
                    {
                        try
                        {
                            this.BeginInvoke((MethodInvoker)delegate
                            {
                                _progress.Value = Math.Max(0, Math.Min(100, pct));
                                _lblStatus.Text = msg;
                            });
                        }
                        catch { }
                    });

                    this.BeginInvoke((MethodInvoker)delegate
                    {
                        _isInstalling = false;
                        _isCompleted = true;
                        _progress.Value = 100;
                        _lblStatus.Text = "Cài đặt thành công vào: " + targetDir;
                        _lblStatus.ForeColor = Color.FromArgb(22, 163, 74);
                        _btnInstall.Text = "Hoàn tất";
                        _btnInstall.BackColor = Color.FromArgb(22, 163, 74);
                        _btnInstall.Enabled = true;
                        _btnCancel.Enabled = true;
                    });
                }
                catch (Exception ex)
                {
                    this.BeginInvoke((MethodInvoker)delegate
                    {
                        _isInstalling = false;
                        _btnInstall.Enabled = true;
                        _btnCancel.Enabled = true;
                        _btnBrowse.Enabled = true;
                        _txtPath.Enabled = true;
                        _chkDesktop.Enabled = true;
                        _chkStartMenu.Enabled = true;
                        _lblStatus.Text = "Lỗi cài đặt: " + ex.Message;
                        _lblStatus.ForeColor = Color.FromArgb(220, 38, 38);
                        MessageBox.Show("Không thể cài đặt phần mềm.\nChi tiết: " + ex.Message, "Lỗi cài đặt", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    });
                }
            });
            worker.IsBackground = true;
            worker.SetApartmentState(ApartmentState.STA);
            worker.Start();
        }

        private void LaunchInstalledApp(string installDir)
        {
            try
            {
                string exe = Path.Combine(installDir, "BHT_MATRIX.exe");
                if (File.Exists(exe))
                {
                    ProcessStartInfo psi = new ProcessStartInfo(exe);
                    psi.WorkingDirectory = installDir;
                    Process.Start(psi);
                }
            }
            catch { }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (_isInstalling)
            {
                e.Cancel = true;
                return;
            }
            base.OnFormClosing(e);
        }
    }
}
