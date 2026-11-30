
const { app, BrowserWindow, ipcMain } = require('electron');
const { SerialPort } = require('serialport');
const path = require('path');

let mainWindow = null;
let serialPort = null;

function sendStatus(message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('serial:status', message);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 1000,
    minHeight: 650,
    title: 'HX RADAR SYSTEM 3D',
    backgroundColor: '#03100d',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('serial:list-ports', async () => {
  try {
    return await SerialPort.list();
  } catch (error) {
    throw new Error('Unable to list serial ports: ' + error.message);
  }
});

ipcMain.handle('serial:connect', async (event, settings) => {
  if (!settings || typeof settings.path !== 'string') {
    throw new Error('A valid COM port must be selected.');
  }

  const baudRate = Number(settings.baudRate);

  const allowedBaudRates = [9600, 19200, 38400, 57600, 115200];

  if (!allowedBaudRates.includes(baudRate)) {
    throw new Error('Unsupported baud rate.');
  }

  const availablePorts = await SerialPort.list();
  const selectedPort = availablePorts.find(
    (port) => port.path === settings.path
  );

  if (!selectedPort) {
    throw new Error('Selected serial port was not found.');
  }

  if (serialPort && serialPort.isOpen) {
    await new Promise((resolve, reject) => {
      serialPort.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  serialPort = new SerialPort({
    path: settings.path,
    baudRate: baudRate,
    autoOpen: false
  });

  await new Promise((resolve, reject) => {
    serialPort.open((error) => {
      if (error) {
        reject(new Error('Connection failed: ' + error.message));
      } else {
        resolve();
      }
    });
  });

  serialPort.on('data', (data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('serial:data', data.toString());
    }
  });

  serialPort.on('error', (error) => {
    sendStatus('Serial error: ' + error.message);
  });

  serialPort.on('close', () => {
    sendStatus('Serial port disconnected.');
  });

  sendStatus('Serial port opened: ' + settings.path);

  return {
    success: true,
    port: settings.path,
    baudRate: baudRate
  };
});

ipcMain.handle('serial:write', async (event, message) => {
  if (typeof message !== 'string' || message.length > 256) {
    throw new Error('Invalid command.');
  }

  if (!serialPort || !serialPort.isOpen) {
    throw new Error('No serial connection is open.');
  }

  await new Promise((resolve, reject) => {
    serialPort.write(message, (error) => {
      if (error) {
        reject(new Error('Command could not be sent: ' + error.message));
      } else {
        serialPort.drain((drainError) => {
          if (drainError) reject(drainError);
          else resolve();
        });
      }
    });
  });

  return { success: true };
});

ipcMain.handle('serial:disconnect', async () => {
  if (!serialPort || !serialPort.isOpen) {
    return { success: true, message: 'Already disconnected.' };
  }

  await new Promise((resolve, reject) => {
    serialPort.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });

  serialPort = null;
  sendStatus('Disconnected.');

  return { success: true };
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  if (serialPort && serialPort.isOpen) {
    serialPort.close();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
                          
