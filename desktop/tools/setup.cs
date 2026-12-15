using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

// 作业统计大师 · 安装程序 / 便携版 / 卸载程序
// 三种模式由文件名或参数决定：
//   文件名含「便携」 或 --portable → 便携模式（解压到 %LOCALAPPDATA%\TeachersKit 后启动）
//   文件名以 uninstall 开头 或 --uninstall → 卸载模式
//   其他 → 安装模式（可选参数 --silent --dir=<路径> --desktop=1 --run=1 用于无人值守安装）
class Setup
{
    const string AppName = "作业统计大师";
    const string Version = "1.1.14";
    const string Launcher = "作业统计大师.exe";
    const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\TeachersKit";

    static string Mode()
    {
        string name = Path.GetFileNameWithoutExtension(Application.ExecutablePath);
        if (name.IndexOf("uninstall", StringComparison.OrdinalIgnoreCase) >= 0) return "uninstall";
        if (name.Contains("便携")) return "portable";
        foreach (string a in Environment.GetCommandLineArgs())
        {
            if (a == "--portable") return "portable";
            if (a == "--uninstall") return "uninstall";
        }
        return "setup";
    }

    static string ArgVal(string key)
    {
        foreach (string a in Environment.GetCommandLineArgs())
            if (a.StartsWith(key + "=", StringComparison.OrdinalIgnoreCase))
                return a.Substring(key.Length + 1).Trim('"');
        return null;
    }

    static bool HasFlag(string flag)
    {
        foreach (string a in Environment.GetCommandLineArgs())
            if (string.Equals(a, flag, StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }

    static string DefaultDir()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            @"Programs\" + AppName);
    }

    static string PortableDir()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            @"TeachersKit\app-" + Version);
    }

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string mode = Mode();
        if (mode == "uninstall") { Uninstall(); return; }
        if (mode == "portable") { Portable(); return; }
        SetupUI();
    }

    // ---------- 公共：解压内嵌应用包 ----------
    static Stream PayloadStream()
    {
        Assembly asm = Assembly.GetExecutingAssembly();
        foreach (string n in asm.GetManifestResourceNames())
            if (n.EndsWith("payload.zip", StringComparison.OrdinalIgnoreCase))
                return asm.GetManifestResourceStream(n);
        return null;
    }

    static void Extract(string targetDir, Action<int, string> progress)
    {
        string temp = Path.Combine(Path.GetTempPath(), "tk-payload-" + Guid.NewGuid().ToString("N") + ".zip");
        try
        {
            using (Stream src = PayloadStream())
            {
                if (src == null) throw new Exception("安装包缺少应用数据，请重新下载。");
                using (FileStream fs = File.Create(temp)) src.CopyTo(fs);
            }
            Directory.CreateDirectory(targetDir);
            using (ZipArchive zip = ZipFile.OpenRead(temp))
            {
                int total = zip.Entries.Count, done = 0;
                foreach (ZipArchiveEntry entry in zip.Entries)
                {
                    string dest = Path.Combine(targetDir, entry.FullName.Replace('/', Path.DirectorySeparatorChar));
                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(dest);
                    }
                    else
                    {
                        Directory.CreateDirectory(Path.GetDirectoryName(dest));
                        entry.ExtractToFile(dest, true);
                    }
                    done++;
                    if (progress != null && done % 20 == 0)
                        progress((int)(done * 100.0 / total), "正在安装：" + entry.Name);
                }
            }
            if (progress != null) progress(100, "安装完成");
        }
        finally
        {
            try { if (File.Exists(temp)) File.Delete(temp); } catch { }
        }
    }

    // ---------- 快捷方式 / 注册表 ----------
    static void WriteUninstaller(string dir)
    {
        Assembly asm = Assembly.GetExecutingAssembly();
        foreach (string n in asm.GetManifestResourceNames())
        {
            if (!n.EndsWith("uninstall.exe", StringComparison.OrdinalIgnoreCase)) continue;
            using (Stream s = asm.GetManifestResourceStream(n))
            using (FileStream fs = File.Create(Path.Combine(dir, "uninstall.exe")))
                s.CopyTo(fs);
            return;
        }
        throw new Exception("安装包缺少卸载程序。");
    }

    static void CreateShortcut(string lnkPath, string target, string workDir, string icon)
    {
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(shellType);
        object lnk = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnkPath });
        Type lt = lnk.GetType();
        lt.InvokeMember("TargetPath", BindingFlags.SetProperty, null, lnk, new object[] { target });
        lt.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, lnk, new object[] { workDir });
        lt.InvokeMember("IconLocation", BindingFlags.SetProperty, null, lnk, new object[] { icon });
        lt.InvokeMember("Description", BindingFlags.SetProperty, null, lnk, new object[] { AppName + " - 作业与课堂管理" });
        lt.InvokeMember("Save", BindingFlags.InvokeMethod, null, lnk, null);
    }

    static string DesktopLnk()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AppName + ".lnk");
    }

    static string StartMenuLnk()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName + ".lnk");
    }

    static void RegisterUninstall(string dir)
    {
        using (RegistryKey k = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            string exe = Path.Combine(dir, Launcher);
            k.SetValue("DisplayName", AppName);
            k.SetValue("DisplayVersion", Version);
            k.SetValue("Publisher", "作业统计大师 团队");
            k.SetValue("DisplayIcon", exe);
            k.SetValue("InstallLocation", dir);
            k.SetValue("UninstallString", "\"" + Path.Combine(dir, "uninstall.exe") + "\"");
            k.SetValue("NoModify", 1, RegistryValueKind.DWord);
            k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
    }

    // ---------- 安装模式 ----------
    static void SetupUI()
    {
        string silentDir = ArgVal("--dir");
        if (HasFlag("--silent") || silentDir != null)
        {
            string dir = silentDir ?? DefaultDir();
            try
            {
                Extract(dir, null);
                WriteUninstaller(dir);
                RegisterUninstall(dir);
                if (HasFlag("--desktop") || ArgVal("--desktop") != null) CreateShortcut(DesktopLnk(), Path.Combine(dir, Launcher), dir, Path.Combine(dir, Launcher));
                CreateShortcut(StartMenuLnk(), Path.Combine(dir, Launcher), dir, Path.Combine(dir, Launcher));
                if (HasFlag("--run")) Process.Start(Path.Combine(dir, Launcher));
                Console.WriteLine("INSTALL_OK " + dir);
                Environment.Exit(0);
            }
            catch (Exception e)
            {
                Console.WriteLine("INSTALL_FAIL " + e.Message);
                Environment.Exit(2);
            }
            return;
        }

        Form form = new Form();
        form.Text = "安装 " + AppName + " " + Version;
        form.ClientSize = new Size(620, 400);
        form.FormBorderStyle = FormBorderStyle.FixedDialog;
        form.MaximizeBox = false;
        form.StartPosition = FormStartPosition.CenterScreen;
        form.BackColor = Color.White;
        form.Font = new Font("Microsoft YaHei UI", 9.5f);

        Label title = new Label();
        title.Text = AppName;
        title.Font = new Font("Microsoft YaHei UI", 22f, FontStyle.Bold);
        title.ForeColor = Color.FromArgb(22, 93, 255);
        title.AutoSize = true;
        title.Location = new Point(34, 26);
        form.Controls.Add(title);

        Label sub = new Label();
        sub.Text = "版本 " + Version + "  ·  本地存储 · 无需联网";
        sub.ForeColor = Color.Gray;
        sub.AutoSize = true;
        sub.Location = new Point(38, 78);
        form.Controls.Add(sub);

        Label dirLabel = new Label();
        dirLabel.Text = "安装位置";
        dirLabel.AutoSize = true;
        dirLabel.Location = new Point(36, 124);
        form.Controls.Add(dirLabel);

        TextBox dirBox = new TextBox();
        dirBox.Text = DefaultDir();
        dirBox.Location = new Point(38, 148);
        dirBox.Width = 460;
        form.Controls.Add(dirBox);

        Button browse = new Button();
        browse.Text = "浏览…";
        browse.Location = new Point(506, 146);
        browse.Width = 78;
        browse.Click += delegate
        {
            using (FolderBrowserDialog fb = new FolderBrowserDialog())
            {
                fb.SelectedPath = dirBox.Text;
                if (fb.ShowDialog() == DialogResult.OK) dirBox.Text = Path.Combine(fb.SelectedPath, AppName);
            }
        };
        form.Controls.Add(browse);

        CheckBox desk = new CheckBox();
        desk.Text = "在桌面创建快捷方式";
        desk.Checked = true;
        desk.Location = new Point(38, 190);
        desk.AutoSize = true;
        form.Controls.Add(desk);

        CheckBox run = new CheckBox();
        run.Text = "安装完成后立即启动";
        run.Checked = true;
        run.Location = new Point(38, 218);
        run.AutoSize = true;
        form.Controls.Add(run);

        Label tip = new Label();
        tip.Text = "数据保存在本机，升级或卸载不会删除已录入的学生与作业数据。";
        tip.ForeColor = Color.Gray;
        tip.AutoSize = true;
        tip.Location = new Point(38, 258);
        form.Controls.Add(tip);

        ProgressBar bar = new ProgressBar();
        bar.Location = new Point(38, 300);
        bar.Width = 546;
        bar.Height = 14;
        bar.Visible = false;
        form.Controls.Add(bar);

        Label status = new Label();
        status.Text = "";
        status.ForeColor = Color.Gray;
        status.AutoSize = true;
        status.Location = new Point(38, 320);
        form.Controls.Add(status);

        Button install = new Button();
        install.Text = "开始安装";
        install.Location = new Point(458, 348);
        install.Width = 126;
        install.Height = 34;
        install.BackColor = Color.FromArgb(22, 93, 255);
        install.ForeColor = Color.White;
        install.FlatStyle = FlatStyle.Flat;
        install.FlatAppearance.BorderSize = 0;
        form.Controls.Add(install);

        install.Click += delegate
        {
            string dir = dirBox.Text.Trim();
            if (dir.Length == 0) return;
            install.Enabled = false;
            browse.Enabled = false;
            bar.Visible = true;
            bar.Value = 0;
            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    Extract(dir, delegate (int pct, string msg)
                    {
                        form.BeginInvoke((MethodInvoker)delegate
                        {
                            bar.Value = Math.Min(100, pct);
                            status.Text = msg;
                        });
                    });
                    WriteUninstaller(dir);
                    RegisterUninstall(dir);
                    CreateShortcut(StartMenuLnk(), Path.Combine(dir, Launcher), dir, Path.Combine(dir, Launcher));
                    if (desk.Checked) CreateShortcut(DesktopLnk(), Path.Combine(dir, Launcher), dir, Path.Combine(dir, Launcher));
                    if (run.Checked) Process.Start(Path.Combine(dir, Launcher));
                    form.BeginInvoke((MethodInvoker)delegate
                    {
                        MessageBox.Show(form, "安装完成！\n\n" + dir, AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
                        form.Close();
                    });
                }
                catch (Exception e)
                {
                    form.BeginInvoke((MethodInvoker)delegate
                    {
                        MessageBox.Show(form, "安装失败：" + e.Message, AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                        install.Enabled = true;
                        browse.Enabled = true;
                    });
                }
            });
        };

        form.ShowDialog();
    }

    // ---------- 便携模式 ----------
    static void Portable()
    {
        string dir = PortableDir();
        Form splash = new Form();
        splash.Text = AppName;
        splash.ClientSize = new Size(420, 200);
        splash.FormBorderStyle = FormBorderStyle.FixedDialog;
        splash.MaximizeBox = false;
        splash.MinimizeBox = false;
        splash.StartPosition = FormStartPosition.CenterScreen;
        splash.BackColor = Color.White;

        Label t = new Label();
        t.Text = AppName;
        t.Font = new Font("Microsoft YaHei UI", 20f, FontStyle.Bold);
        t.ForeColor = Color.FromArgb(22, 93, 255);
        t.AutoSize = true;
        t.Location = new Point(28, 26);
        splash.Controls.Add(t);

        ProgressBar bar = new ProgressBar();
        bar.Location = new Point(30, 96);
        bar.Width = 360;
        splash.Controls.Add(bar);

        Label st = new Label();
        st.Text = "正在准备本地文件…";
        st.ForeColor = Color.Gray;
        st.AutoSize = true;
        st.Location = new Point(30, 122);
        splash.Controls.Add(st);

        bool ready = File.Exists(Path.Combine(dir, Launcher));
        splash.Shown += delegate
        {
            if (ready)
            {
                Process.Start(Path.Combine(dir, Launcher));
                splash.Close();
                return;
            }
            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    if (Directory.Exists(dir)) Directory.Delete(dir, true);
                    Extract(dir, delegate (int pct, string msg)
                    {
                        splash.BeginInvoke((MethodInvoker)delegate { bar.Value = Math.Min(100, pct); st.Text = msg; });
                    });
                    splash.BeginInvoke((MethodInvoker)delegate
                    {
                        Process.Start(Path.Combine(dir, Launcher));
                        splash.Close();
                    });
                }
                catch (Exception e)
                {
                    splash.BeginInvoke((MethodInvoker)delegate
                    {
                        MessageBox.Show(splash, "启动失败：" + e.Message, AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                        splash.Close();
                    });
                }
            });
        };
        splash.ShowDialog();
    }

    // ---------- 卸载模式 ----------
    static void Uninstall()
    {
        string dir = ArgVal("--dir");
        if (dir == null)
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(UninstallKey))
            {
                if (k != null) dir = k.GetValue("InstallLocation") as string;
            }
        }
        if (dir == null) dir = DefaultDir();
        if (!HasFlag("--silent"))
        {
            DialogResult r = MessageBox.Show("确定要卸载 " + AppName + " 吗？\n\n" + dir +
                "\n\n学生、作业等数据会保留在系统用户目录中。", AppName,
                MessageBoxButtons.YesNo, MessageBoxIcon.Question);
            if (r != DialogResult.Yes) return;
        }
        try
        {
            foreach (string lnk in new string[] { DesktopLnk(), StartMenuLnk() })
                if (File.Exists(lnk)) File.Delete(lnk);
            Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
            string cmd = "ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"" + dir + "\"";
            Process.Start(new ProcessStartInfo("cmd.exe", "/c " + cmd) { WindowStyle = ProcessWindowStyle.Hidden, UseShellExecute = false });
            if (!HasFlag("--silent"))
                MessageBox.Show("已卸载。", AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
            Environment.Exit(0);
        }
        catch (Exception e)
        {
            MessageBox.Show("卸载时出错：" + e.Message, AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

