const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

let mainWindow;

function checkServerReady(port, callback) {
  const req = http.get(`http://127.0.0.1:${port}/api/settings`, (res) => {
    if (res.statusCode === 200) {
      console.log('Servidor backend responde correctamente en http://127.0.0.1:' + port);
      callback();
    } else {
      console.log('Servidor respondió con código:', res.statusCode);
      setTimeout(() => checkServerReady(port, callback), 300);
    }
  });
  req.on('error', (err) => {
    console.log('Esperando que el servidor backend esté listo (' + err.message + ')...');
    setTimeout(() => checkServerReady(port, callback), 400);
  });
}

function createWindow() {
  console.log('Creando ventana de la aplicación de escritorio...');
  
  const windowOptions = {
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    title: 'Taller Katmandú - Gestión de Carpintería',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    autoHideMenuBar: false,
    backgroundColor: '#ffffff',
    show: true
  };

  const iconCandidates = [
    path.join(__dirname, 'icon.ico'),
    path.join(__dirname, 'icon.png'),
    path.join(__dirname, '..', 'electron', 'icon.ico'),
    path.join(__dirname, '..', 'electron', 'icon.png'),
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.join(process.resourcesPath || '', 'icon.png')
  ];
  for (const ic of iconCandidates) {
    if (fs.existsSync(ic)) {
      windowOptions.icon = ic;
      break;
    }
  }

  mainWindow = new BrowserWindow(windowOptions);
  mainWindow.maximize();

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error('Error al cargar URL en Electron:', errorCode, errorDescription, validatedURL);
    // Intentar recargar tras 1 segundo
    setTimeout(() => {
      if (mainWindow) mainWindow.loadURL('http://127.0.0.1:3001');
    }, 1000);
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[Renderer Console]:`, message);
  });

  mainWindow.loadURL('http://127.0.0.1:3001');

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  console.log('Electron iniciado. Verificando servidor backend...');
  if (app.isPackaged) {
    process.env.NODE_ENV = 'production';
    const userDataPath = app.getPath('userData');
    process.env.APP_DATA_DIR = path.join(userDataPath, 'data');
    process.env.APP_RESOURCES_DIR = process.resourcesPath;
    console.log('Modo empaquetado activo. Directorio de datos de usuario:', process.env.APP_DATA_DIR);
  }

  try {
    require('../server/index.js');
  } catch (e) {
    console.log('Servidor ya en ejecución o mensaje:', e.message);
  }

  checkServerReady(3001, () => {
    createWindow();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
