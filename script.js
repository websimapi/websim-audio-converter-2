// Worker setup for FFmpeg
let ffmpegWorker = null;
let workerCallbacks = {};
let workerReady = false;

// Track logs and progress
const logMessages = [];
const progressEvents = [];

// Create a function to initialize the worker
function initializeWorker() {
  if (ffmpegWorker) return Promise.resolve();
  
  return new Promise((resolve, reject) => {
    try {
      ffmpegWorker = new Worker('/ffmpeg.worker.js');
      
      ffmpegWorker.onmessage = function(e) {
        const { type, id, data, error, success } = e.data;
        
        if (type === 'log') {
          logMessages.push(data);
          updateLogDisplay();
          return;
        }
        
        if (type === 'progress') {
          progressEvents.push(data);
          updateProgressDisplay(data);
          return;
        }
        
        // Handle callbacks
        if (id && workerCallbacks[id]) {
          if (error) {
            workerCallbacks[id].reject(new Error(error));
          } else {
            workerCallbacks[id].resolve(data || success);
          }
          delete workerCallbacks[id];
        }
        
        // Special case for loaded event
        if (type === 'loaded') {
          workerReady = true;
          resolve();
        }
      };
      
      ffmpegWorker.onerror = function(err) {
        reject(err);
      };
      
      // Send load command to worker
      const loadId = Date.now().toString();
      workerCallbacks[loadId] = { resolve, reject };
      ffmpegWorker.postMessage({ type: 'load', id: loadId });
      
    } catch (err) {
      reject(err);
    }
  });
}

// Helper function to generate a unique ID for callbacks
function generateCallbackId() {
  return Date.now().toString() + Math.random().toString().slice(2);
}

// Function to send commands to the worker
function sendCommand(type, data) {
  return new Promise((resolve, reject) => {
    if (!ffmpegWorker || !workerReady) {
      reject(new Error('FFmpeg worker not initialized'));
      return;
    }
    
    const id = generateCallbackId();
    workerCallbacks[id] = { resolve, reject };
    ffmpegWorker.postMessage({ type, data, id });
  });
}

// Helper function to update the log display
function updateLogDisplay() {
  const logDiv = document.getElementById('log');
  if (logDiv) {
    // Keep the last 100 log entries to prevent the log from growing too large
    const recentLogs = logMessages.slice(-100);
    logDiv.textContent = recentLogs.map(log => {
      if (typeof log === 'string') return log;
      return `[${log.type || 'info'}] ${log.message || JSON.stringify(log)}`;
    }).join('\n');
    logDiv.scrollTop = logDiv.scrollHeight;
  }
}

// Helper function to update progress display
function updateProgressDisplay(progress) {
  const statusDiv = document.getElementById('status');
  if (statusDiv && progress) {
    if (progress.progress >= 0 && progress.progress <= 1) {
      const percentage = Math.round(progress.progress * 100);
      const timeStr = progress.time ? `(Time: ${Math.round(progress.time / 1000)}s)` : '';
      statusDiv.textContent = `Converting... ${percentage}% ${timeStr}`;
    } else {
      statusDiv.textContent = `Converting... (Processing)`;
    }
  }
}

// Function to write a file to the worker
async function writeFileToWorker(path, fileData) {
  return sendCommand('writeFile', { path, fileData });
}

// Function to read a file from the worker
async function readFileFromWorker(path, encoding = 'binary') {
  return sendCommand('readFile', { path, encoding });
}

// Function to execute a command
async function execCommand(args, timeout = -1) {
  return sendCommand('exec', { args, timeout });
}

// Function to delete a file
async function deleteFileInWorker(path) {
  return sendCommand('deleteFile', { path });
}

// Helper function to fetch file data as Uint8Array
async function getFileData(file) {
  const arrayBuffer = await file.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

// UI Elements
const audioFileInput = document.getElementById('audioFile');
const convertBtn = document.getElementById('convertBtn');
const statusDiv = document.getElementById('status');
const downloadLink = document.getElementById('downloadLink');
const logDiv = document.getElementById('log');

// Manage selected file
let selectedFile = null;

// Initialize the page
async function init() {
  statusDiv.textContent = 'Initializing FFmpeg...';
  logDiv.textContent = 'Starting FFmpeg initialization...\n';
  
  try {
    await initializeWorker();
    statusDiv.textContent = 'FFmpeg loaded. Please select an audio file.';
    audioFileInput.disabled = false;
  } catch (error) {
    console.error('Error initializing FFmpeg:', error);
    statusDiv.textContent = 'Failed to initialize FFmpeg. Check console/log for details.';
    logDiv.textContent += `\nError: ${error.message || error}\n`;
  }
}

audioFileInput.addEventListener('change', (event) => {
  selectedFile = event.target.files[0];
  if (selectedFile && workerReady) {
    convertBtn.disabled = false;
    statusDiv.textContent = `Selected file: ${selectedFile.name}`;
    downloadLink.style.display = 'none';
    downloadLink.href = '';
  } else if (!workerReady) {
    statusDiv.textContent = 'FFmpeg is still loading. Please wait.';
    convertBtn.disabled = true;
  } else {
    convertBtn.disabled = true;
    statusDiv.textContent = 'Please select an audio file.';
  }
});

convertBtn.addEventListener('click', async () => {
  if (!selectedFile || !workerReady) {
    statusDiv.textContent = 'Please select a file first or wait for FFmpeg to load properly.';
    return;
  }

  convertBtn.disabled = true;
  audioFileInput.disabled = true;
  statusDiv.textContent = 'Starting conversion...';
  logDiv.textContent += '\n--- Conversion Log ---\n';

  try {
    const inputFileName = selectedFile.name;
    // Sanitize filename slightly for FFmpeg
    const safeInputFileName = inputFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const baseName = safeInputFileName.substring(0, safeInputFileName.lastIndexOf('.')) || safeInputFileName;
    const outputFileName = `${baseName}_converted.mp3`;

    logDiv.textContent += `Input file: ${safeInputFileName}\n`;
    logDiv.textContent += `Output file: ${outputFileName}\n`;

    const fileData = await getFileData(selectedFile);
    logDiv.textContent += `Writing ${safeInputFileName} to virtual filesystem...\n`;
    await writeFileToWorker(safeInputFileName, fileData);
    logDiv.textContent += `Write complete.\n`;

    logDiv.textContent += `Executing FFmpeg command: -i "${safeInputFileName}" ${outputFileName}\n`;
    await execCommand(['-i', safeInputFileName, outputFileName]);
    logDiv.textContent += `FFmpeg execution finished.\n`;

    logDiv.textContent += `Reading ${outputFileName} from virtual filesystem...\n`;
    const data = await readFileFromWorker(outputFileName);
    logDiv.textContent += `Read complete (${data.length} bytes).\n`;

    const blob = new Blob([data.buffer], { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);

    downloadLink.href = url;
    downloadLink.download = outputFileName;
    downloadLink.style.display = 'inline-block';
    statusDiv.textContent = 'Conversion successful! Click the link below to download.';
    logDiv.textContent += `\nConversion successful! Output ready for download.\n`;

    // Clean up virtual filesystem
    try {
      logDiv.textContent += `Cleaning up virtual files...\n`;
      await deleteFileInWorker(safeInputFileName);
      await deleteFileInWorker(outputFileName);
      logDiv.textContent += `Cleanup complete.\n`;
    } catch (cleanupError) {
      console.warn('Error during file cleanup:', cleanupError);
      logDiv.textContent += `Warning: Error during file cleanup - ${cleanupError.message}\n`;
    }

  } catch (error) {
    console.error('Error during conversion:', error);
    statusDiv.textContent = 'An error occurred during conversion. Check the console/log for details.';
    logDiv.textContent += `\n--- ERROR During Conversion ---\n ${error?.message || error}\n`;
    if (error?.stack) {
      logDiv.textContent += `Stack trace:\n${error.stack}\n`;
    }
  } finally {
    // Re-enable input even if cleanup failed
    audioFileInput.disabled = false;
    // Reset file input state
    selectedFile = null;
    audioFileInput.value = ''; // Clear the file input visually
    convertBtn.disabled = true; // Keep convert disabled until a new file is selected
  }
});

// Initialize the page
window.addEventListener('DOMContentLoaded', init);