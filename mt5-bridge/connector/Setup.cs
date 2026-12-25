using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Discipline Secrets MT5 Connector Setup")]
[assembly: AssemblyVersion("1.1.0.0")]

internal static class Setup
{
    private const string Name = "Discipline Secrets MT5 Connector";
    private const string RootName = "DisciplineSecretsConnector";
    private static void Extract(string archive, string destination) {
        string root = Path.GetFullPath(destination).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        using (ZipArchive zip = ZipFile.OpenRead(archive)) {
            foreach (ZipArchiveEntry entry in zip.Entries) {
                string path = Path.GetFullPath(Path.Combine(root, entry.FullName.Replace('/', Path.DirectorySeparatorChar)));
                if (!path.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Invalid package path.");
                if (entry.Name.Length == 0) { Directory.CreateDirectory(path); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                entry.ExtractToFile(path, true);
            }
        }
    }
    [STAThread] private static int Main(string[] args) {
        string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), RootName);
        string app = Path.Combine(root, "app"), stage = Path.Combine(root, "app-stage-" + Guid.NewGuid().ToString("N"));
        string old = Path.Combine(root, "app-backup-" + Guid.NewGuid().ToString("N"));
        string archive = Path.Combine(stage, "payload.zip");
        try {
            bool existing;
            using (new Mutex(false, @"Local\DisciplineSecretsMT5Connector", out existing)) {
                if (!existing) { MessageBox.Show("Exit the existing connector from its system tray menu, then run Setup again.", Name); return 1; }
                if (MessageBox.Show("Install or update the MT5 Connector for your Windows user? It will start at Windows sign-in. Existing encrypted connection settings are preserved.", Name, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 1;
                Directory.CreateDirectory(stage);
                using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream("connector-payload.zip"))
                using (FileStream target = File.Create(archive)) source.CopyTo(target);
                Extract(archive, stage); File.Delete(archive);
                if (!File.Exists(Path.Combine(stage, "Connector.exe")) || !File.Exists(Path.Combine(stage, "runtime", "python.exe"))) throw new InvalidDataException("Incomplete installer package.");
                if (Directory.Exists(app)) Directory.Move(app, old);
                try { Directory.Move(stage, app); } catch { if (Directory.Exists(old)) Directory.Move(old, app); throw; }
                string executable = Path.Combine(app, "Connector.exe");
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run"))
                    key.SetValue("DisciplineSecretsMT5Connector", "\"" + executable + "\" --startup");
                // A Start Menu shortcut, without modifying other installations.
                string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                string shortcut = Path.Combine(programs, Name + ".lnk");
                try {
                    Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                    object shell = Activator.CreateInstance(shellType);
                    object link = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcut });
                    Type linkType = link.GetType();
                    linkType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[] { executable });
                    linkType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[] { app });
                    linkType.InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
                } catch {}
                if (Directory.Exists(old)) { try { Directory.Delete(old, true); } catch {} }
                MessageBox.Show("Installation complete. Open the connector and select Connect. If the old CMD bridge is running, close it first.", Name);
                // Release installer mutex before launching the application.
            }
            Process.Start(Path.Combine(app, "Connector.exe"));
            return 0;
        } catch (Exception error) {
            MessageBox.Show("Setup could not complete: " + error.Message, Name, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
