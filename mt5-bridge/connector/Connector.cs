using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("Discipline Secrets MT5 Connector")]
[assembly: System.Reflection.AssemblyVersion("1.1.0.0")]

internal sealed class Connector : Form
{
    internal const string MutexName = @"Local\DisciplineSecretsMT5Connector";
    private readonly string stateDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DisciplineSecretsConnector", "state");
    private readonly Label state = new Label();
    private readonly Label detail = new Label();
    private readonly Button connect = new Button();
    private readonly Button disconnect = new Button();
    private readonly NotifyIcon tray = new NotifyIcon();
    private readonly JavaScriptSerializer json = new JavaScriptSerializer();
    private Process worker;
    private bool exiting;
    private bool disconnecting;

    private Connector(bool background)
    {
        Directory.CreateDirectory(stateDir);
        Text = "Discipline Secrets MT5 Connector"; Size = new Size(420, 225);
        FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen; Icon = SystemIcons.Application;
        BackColor = Color.FromArgb(15, 23, 42); ForeColor = Color.White;
        Font = new Font("Segoe UI", 10);
        state.AutoSize = true; state.Location = new Point(22, 22); state.Font = new Font("Segoe UI", 14, FontStyle.Bold);
        detail.Location = new Point(24, 58); detail.Size = new Size(357, 65); detail.ForeColor = Color.Gainsboro;
        connect.Text = "Connect"; connect.Location = new Point(24, 130); connect.Size = new Size(170, 35);
        disconnect.Text = "Disconnect"; disconnect.Location = new Point(206, 130); disconnect.Size = new Size(170, 35);
        foreach (Button button in new[] { connect, disconnect }) { button.FlatStyle = FlatStyle.Flat; button.ForeColor = Color.White; button.BackColor = Color.FromArgb(30, 41, 59); }
        Controls.AddRange(new Control[] { state, detail, connect, disconnect });
        connect.Click += delegate { StartWorker(true); };
        disconnect.Click += delegate { Disconnect(); };
        tray.Icon = SystemIcons.Application; tray.Visible = true;
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open", null, delegate { OpenWindow(); });
        menu.Items.Add("Connect", null, delegate { StartWorker(true); });
        menu.Items.Add("Disconnect", null, delegate { Disconnect(); });
        menu.Items.Add("Exit connector", null, delegate { ExitConnector(); });
        tray.ContextMenuStrip = menu; tray.DoubleClick += delegate { OpenWindow(); };
        Shown += delegate {
            SetStatus("Disconnected", "Connect once using your website Google account.");
            if (background) Hide();
            if (File.Exists(Path.Combine(stateDir, "connection.dat")) && !File.Exists(Path.Combine(stateDir, "disconnected"))) StartWorker(false);
        };
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (!exiting && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); }
            else { StopProcess(); tray.Visible = false; }
        };
    }
    private void OpenWindow() { Show(); WindowState = FormWindowState.Normal; Activate(); }
    private void SetStatus(string value, string message)
    {
        if (IsDisposed) return;
        if (InvokeRequired) { try { BeginInvoke((Action)(() => SetStatus(value, message))); } catch (InvalidOperationException) {} return; }
        state.Text = value;
        state.ForeColor = value == "Connected" ? Color.LightGreen : value == "Error" ? Color.LightCoral : Color.White;
        detail.Text = message;
        tray.Text = "MT5 Connector: " + value;
        connect.Enabled = worker == null && !disconnecting;
        disconnect.Enabled = !disconnecting && (worker != null || File.Exists(Path.Combine(stateDir, "connection.dat")));
    }
    private void StartWorker(bool interactive)
    {
        if (worker != null || disconnecting) return;
        try {
            if (interactive) File.Delete(Path.Combine(stateDir, "disconnected"));
            string directory = AppDomain.CurrentDomain.BaseDirectory;
            var process = new Process();
            process.StartInfo = new ProcessStartInfo {
                FileName = Path.Combine(directory, "runtime", "python.exe"),
                Arguments = "-s -u \"" + Path.Combine(directory, "worker.py") + "\" --state-dir \"" + stateDir + "\"" + (interactive ? " --connect" : ""),
                WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true
            };
            process.StartInfo.EnvironmentVariables["PYTHONNOUSERSITE"] = "1";
            process.StartInfo.EnvironmentVariables["PYTHONUTF8"] = "1";
            process.EnableRaisingEvents = true;
            process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) {
                if (e.Data == null || !e.Data.StartsWith("STATUS|")) return;
                try {
                    var message = json.Deserialize<WorkerStatus>(e.Data.Substring(7));
                    if (!disconnecting) SetStatus(message.state, message.message);
                } catch {}
            };
            process.ErrorDataReceived += delegate {};
            process.Exited += delegate {
                try { BeginInvoke((Action)(() => {
                    if (worker != process) return;
                    worker = null; process.Dispose();
                    if (disconnecting) { disconnecting = false; FinishDisconnect(); }
                    else if (state.Text != "Error") SetStatus("Disconnected", "Connection stopped. Click Connect to retry.");
                    else { connect.Enabled = true; disconnect.Enabled = File.Exists(Path.Combine(stateDir, "connection.dat")); }
                })); } catch {}
            };
            worker = process;
            process.Start(); process.BeginOutputReadLine(); process.BeginErrorReadLine();
            SetStatus("Connecting", interactive ? "Complete Google sign-in in your browser." : "Restoring your authorized connection.");
        } catch { worker = null; SetStatus("Error", "Unable to start the connector. Reinstall the application."); }
    }
    private void Disconnect()
    {
        if (disconnecting) return;
        try {
            // Persistent intent is written before the worker is asked to stop.
            File.WriteAllText(Path.Combine(stateDir, "disconnected"), "");
            disconnecting = true; SetStatus("Disconnected", "Stopping synchronization…");
            if (worker == null) { disconnecting = false; FinishDisconnect(); }
        } catch { disconnecting = false; SetStatus("Error", "Could not save disconnect state. Please try again."); }
    }
    private void FinishDisconnect() {
        try {
            File.Delete(Path.Combine(stateDir, "connection.dat"));
            File.Delete(Path.Combine(stateDir, "connection.tmp"));
            SetStatus("Disconnected", "Connect again to authorize synchronization.");
        } catch { SetStatus("Error", "Could not remove the saved connection."); }
    }
    private void StopProcess() {
        // Normal Windows shutdown/Exit preserves the encrypted login and authorization.
        if (worker != null) { try { if (!worker.HasExited) worker.Kill(); } catch {} }
    }
    private void ExitConnector() { exiting = true; StopProcess(); tray.Visible = false; Close(); }
    private sealed class WorkerStatus { public string state {get;set;} public string message {get;set;} }
    [STAThread] private static void Main(string[] args) {
        bool created;
        using (var mutex = new Mutex(true, MutexName, out created)) {
            if (!created) return;
            Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Connector(Array.IndexOf(args, "--startup") >= 0));
        }
    }
}
