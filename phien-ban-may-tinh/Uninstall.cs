using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace PhanMemTaoMaTranSetup
{
    static class UninstallProgram
    {
        private const string AppDisplayName = "Phan mem Tao Ma tran & De kiem tra";
        private const string UninstallRegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\PhanMemTaoMaTran";

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string installDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
            bool silent = false;
            foreach (string a in args)
            {
                if (string.Equals(a, "/S", StringComparison.OrdinalIgnoreCase)) silent = true;
            }

            if (silent)
            {
                PerformUninstall(installDir, false);
                return;
            }

            using (UninstallForm form = new UninstallForm(installDir))
            {
                if (form.ShowDialog() == DialogResult.OK)
                {
                    PerformUninstall(installDir, form.DeleteUserData);
                    MessageBox.Show(
                        "Da go cai dat Phan mem Tao Ma tran & De kiem tra thanh cong.",
                        "Go cai dat hoan tat",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information
                    );
                }
            }
        }

        private static void PerformUninstall(string installDir, bool deleteUserData)
        {
            StopProcessesInDirectory(installDir);

            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string desktopLnk = Path.Combine(desktop, "Phần mềm Tạo Ma trận.lnk");
                if (File.Exists(desktopLnk)) File.Delete(desktopLnk);
            }
            catch { }

            try
            {
                string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                string startFolder = Path.Combine(programs, "Phần mềm Tạo Ma trận");
                if (Directory.Exists(startFolder)) Directory.Delete(startFolder, true);
            }
            catch { }

            try
            {
                Registry.CurrentUser.DeleteSubKeyTree(UninstallRegKey, false);
            }
            catch { }

            string[] dirsToDelete = deleteUserData
                ? new string[] { "app", "node", "node_modules", "data" }
                : new string[] { "app", "node", "node_modules" };

            foreach (string d in dirsToDelete)
            {
                string target = Path.Combine(installDir, d);
                try { if (Directory.Exists(target)) Directory.Delete(target, true); } catch { }
            }

            string[] filesToDelete = deleteUserData
                ? new string[] { "PhanMemTaoMaTran.exe", "server.cjs", "HUONG_DAN_SU_DUNG.txt", "app.ico", ".env" }
                : new string[] { "PhanMemTaoMaTran.exe", "server.cjs", "HUONG_DAN_SU_DUNG.txt", "app.ico" };

            foreach (string f in filesToDelete)
            {
                string target = Path.Combine(installDir, f);
                try { if (File.Exists(target)) File.Delete(target); } catch { }
            }

            try
            {
                string selfExe = Path.Combine(installDir, "Uninstall.exe");
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "cmd.exe";
                psi.Arguments = string.Format(
                    "/c ping 127.0.0.1 -n 3 >nul & del /f /q \"{0}\" & rmdir \"{1}\" 2>nul",
                    selfExe,
                    installDir
                );
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process.Start(psi);
            }
            catch { }
        }

        private static void StopProcessesInDirectory(string dir)
        {
            string normDir = Path.GetFullPath(dir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            string[] names = new string[] { "PhanMemTaoMaTran", "node" };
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

    class UninstallForm : Form
    {
        private CheckBox _chkDeleteData;
        public bool DeleteUserData { get { return _chkDeleteData.Checked; } }

        public UninstallForm(string installDir)
        {
            this.Text = "Gỡ cài đặt Phần mềm Tạo Ma trận";
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.ClientSize = new Size(460, 220);
            this.Font = new Font("Segoe UI", 9.5f);
            try { this.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            Label lblTitle = new Label();
            lblTitle.Text = "Gỡ cài đặt Phần mềm Tạo Ma trận & Đề kiểm tra";
            lblTitle.Font = new Font("Segoe UI", 11f, FontStyle.Bold);
            lblTitle.Location = new Point(20, 18);
            lblTitle.Size = new Size(420, 26);

            Label lblPath = new Label();
            lblPath.Text = "Thư mục cài đặt:\n" + installDir;
            lblPath.Location = new Point(20, 52);
            lblPath.Size = new Size(420, 44);

            _chkDeleteData = new CheckBox();
            _chkDeleteData.Text = "Xóa luôn dữ liệu cá nhân, bài làm đã lưu và file .env";
            _chkDeleteData.Location = new Point(20, 108);
            _chkDeleteData.Size = new Size(420, 26);
            _chkDeleteData.Checked = false;

            Button btnUninstall = new Button();
            btnUninstall.Text = "Gỡ cài đặt";
            btnUninstall.BackColor = Color.FromArgb(220, 38, 38);
            btnUninstall.ForeColor = Color.White;
            btnUninstall.FlatStyle = FlatStyle.Flat;
            btnUninstall.Location = new Point(236, 160);
            btnUninstall.Size = new Size(105, 34);
            btnUninstall.DialogResult = DialogResult.OK;

            Button btnCancel = new Button();
            btnCancel.Text = "Hủy";
            btnCancel.Location = new Point(350, 160);
            btnCancel.Size = new Size(90, 34);
            btnCancel.DialogResult = DialogResult.Cancel;

            this.Controls.Add(lblTitle);
            this.Controls.Add(lblPath);
            this.Controls.Add(_chkDeleteData);
            this.Controls.Add(btnUninstall);
            this.Controls.Add(btnCancel);
            this.AcceptButton = btnUninstall;
            this.CancelButton = btnCancel;
        }
    }
}
