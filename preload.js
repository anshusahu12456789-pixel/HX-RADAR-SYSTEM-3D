
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hxRadar', {
  listPorts: () => {
    return ipcRenderer.invoke('serial:list-ports');
  },

  connect: (settings) => {
    return ipcRenderer.invoke('serial:connect', settings);
  },

  disconnect: () => {
    return ipcRenderer.invoke('serial:disconnect');
  },

  sendCommand: (command) => {
    return ipcRenderer.invoke('serial:write', command);
  },

  onData: (callback) => {
    if (typeof callback !== 'function') {
      return () => {};
    }

    const listener = (event, data) => {
      callback(data);
    };

    ipcRenderer.on('serial:data', listener);

    return () => {
      ipcRenderer.removeListener('serial:data', listener);
    };
  },

  onStatus: (callback) => {
    if (typeof callback !== 'function') {
      return () => {};
    }

    const listener = (event, status) => {
      callback(status);
    };

    ipcRenderer.on('serial:status', listener);

    return () => {
      ipcRenderer.removeListener('serial:status', listener);
    };
  }
});
