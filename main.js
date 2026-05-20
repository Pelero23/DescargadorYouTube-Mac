const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const YTDlpWrap = require("yt-dlp-wrap").default;
const ffmpegPath = require("ffmpeg-static");

let mainWindow;
let ytDlpWrap;

const ytDlpBinaryPath = path.join(app.getPath("userData"), process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");

async function ensureYtDlp() {
  if (!fs.existsSync(ytDlpBinaryPath)) {
    await YTDlpWrap.downloadFromGithub(ytDlpBinaryPath);
  }
  ytDlpWrap = new YTDlpWrap(ytDlpBinaryPath);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 700,
    height: 550,
    resizable: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    title: "Descargador YouTube",
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile("index.html");
}

app.whenReady().then(async () => {
  await ensureYtDlp();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("select-folder", async () => {
  const result = await dialog.showOpenDialog(mainWindow, { properties: ["openDirectory"] });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle("download-video", async (event, { url, folder }) => {
  return new Promise((resolve, reject) => {
    const realFfmpegPath = ffmpegPath.replace("app.asar", "app.asar.unpacked");
    const ytdlpProcess = ytDlpWrap.exec([
      url,
      "-f", "bv*[ext=mp4][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4]/b",
      "--merge-output-format", "mp4",
      "-o", path.join(folder, "%(title)s.%(ext)s"),
      "--ffmpeg-location", realFfmpegPath,
      "--no-warnings",
      "--newline",
    ]);

    ytdlpProcess.on("progress", (progress) => {
      mainWindow.webContents.send("download-progress", {
        percent: progress.percent || 0,
        speed: progress.currentSpeed || "",
        eta: progress.eta || "",
      });
    });

    ytdlpProcess.on("close", () => resolve({ success: true }));
    ytdlpProcess.on("error", (err) => reject(err.message));
  });
});
