// Access the FFmpeg class from the global FFmpegWASM object
// provided by the new ffmpeg.min.js
const { FFmpeg } = FFmpegWASM;

const audioFileInput = document.getElementById('audioFile');
const convertBtn = document.getElementById('convertBtn');
const statusDiv = document.getElementById('status');
const downloadLink = document.getElementById('downloadLink');
const logDiv = document.getElementById('log');

let ffmpeg = null;
let selectedFile = null;

// Helper function to fetch file data as Uint8Array
async function getFileData(file) {
    const arrayBuffer = await file.arrayBuffer();
    return new Uint8Array(arrayBuffer);
}

async function loadFFmpeg() {
    statusDiv.textContent = 'Initializing FFmpeg instance...';
    logDiv.textContent = 'Initializing...\n'; // Clear and add initial message
    try {
        ffmpeg = new FFmpeg();
        logDiv.textContent += 'FFmpeg instance created.\n';

        ffmpeg.on('log', ({ type, message }) => {
             // Ensure message is a string before appending
             const logMessage = typeof message === 'string' ? message : JSON.stringify(message);
             logDiv.textContent += `[${type || 'info'}] ${logMessage}\n`;
             logDiv.scrollTop = logDiv.scrollHeight;
        });

        ffmpeg.on('progress', ({ progress, time }) => {
            // Progress might be NaN or Infinity at the start, filter it
            if (progress >= 0 && progress <= 1) {
                const percentage = Math.round(progress * 100);
                // Time might be undefined initially
                const timeStr = time ? `(Time: ${Math.round(time / 1000)}s)` : '';
                statusDiv.textContent = `Converting... ${percentage}% ${timeStr}`;
            } else {
                 statusDiv.textContent = `Converting... (Processing)`; // Fallback message
            }
        });


        // Explicitly provide the path to the core script
        const coreURL = '/ffmpeg-core.min.js';
        // const wasmURL = '/ffmpeg-core.wasm'; // Usually needed, but not provided as an asset. Library might infer or fail.
        // const workerURL = '/ffmpeg.worker.js'; // Usually needed, but not provided as an asset. Library might infer or fail.

        const baseURL = new URL(coreURL, document.baseURI).href;
        logDiv.textContent += `Attempting to load core script from: ${baseURL}\n(This requires the core script and potentially WASM/Worker files to be accessible at the expected paths)\n`;
        statusDiv.textContent = 'Loading ffmpeg-core.js... This might take a moment.';


        // If loading hangs here, it's often due to:
        // 1. The coreURL path being incorrect.
        // 2. Missing WASM file (e.g., ffmpeg-core.wasm).
        // 3. Missing Worker script (e.g., ffmpeg.worker.js) that ffmpeg.min.js tries to load internally.
        // 4. Browser compatibility issues or security restrictions (CORS, COOP/COEP headers if needed).
        await ffmpeg.load({ coreURL }); // Pass only coreURL, hoping the library can manage the rest or defaults correctly

        logDiv.textContent += 'ffmpeg.load() process finished.\n'; // This indicates the await call returned
        if (ffmpeg.loaded) {
             logDiv.textContent += 'FFmpeg successfully loaded!\n';
             statusDiv.textContent = 'FFmpeg loaded. Please select an audio file.';
             audioFileInput.disabled = false;
        } else {
             // Should not happen if await ffmpeg.load() resolves without error, but check just in case
             throw new Error("ffmpeg.load() completed but ffmpeg.loaded is false.");
        }

    } catch (error) {
        console.error('Error during FFmpeg load process:', error);
        statusDiv.textContent = 'Failed to load FFmpeg. Check console/log for details.';
        // Provide more specific error details in the log
        logDiv.textContent += `\n--- ERROR Loading FFmpeg ---\n`;
        logDiv.textContent += `Error: ${error?.message || error}\n`;
        if (error?.stack) {
             logDiv.textContent += `Stack trace:\n${error.stack}\n`;
        }
         // Suggest common causes
        logDiv.textContent += `\nCommon causes for loading failure:\n`;
        logDiv.textContent += `- Network error: Check if '/ffmpeg-core.min.js' (and potentially related .wasm or worker .js files) loaded successfully in the browser's Network tab.\n`;
        logDiv.textContent += `- Missing files: Ensure all required FFmpeg WASM files (core, wasm, worker) are available and correctly named/pathed.\n`;
        logDiv.textContent += `- Browser issues: Check the browser console for other errors (e.g., security policy violations).\n`;
        logDiv.textContent += `Attempted to load core from: ${new URL('/ffmpeg-core.min.js', document.baseURI).href}\n`;
    }
}

audioFileInput.addEventListener('change', (event) => {
    selectedFile = event.target.files[0];
    if (selectedFile && ffmpeg && ffmpeg.loaded) {
        convertBtn.disabled = false;
        statusDiv.textContent = `Selected file: ${selectedFile.name}`;
        downloadLink.style.display = 'none';
        downloadLink.href = '';
        // logDiv.textContent = ''; // Keep load logs visible
    } else if (!ffmpeg || !ffmpeg.loaded){
         statusDiv.textContent = 'FFmpeg is still loading or failed to load. Please wait or check logs.';
         convertBtn.disabled = true;
    } else {
        convertBtn.disabled = true;
        statusDiv.textContent = 'Please select an audio file.';
    }
});

convertBtn.addEventListener('click', async () => {
    if (!selectedFile || !ffmpeg || !ffmpeg.loaded) {
        statusDiv.textContent = 'Please select a file first or wait for FFmpeg to load properly.';
        return;
    }

    convertBtn.disabled = true;
    audioFileInput.disabled = true;
    statusDiv.textContent = 'Starting conversion...';
    logDiv.textContent += '\n--- Conversion Log ---\n'; // Append to existing logs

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
        await ffmpeg.writeFile(safeInputFileName, fileData);
        logDiv.textContent += `Write complete.\n`;

        logDiv.textContent += `Executing FFmpeg command: -i "${safeInputFileName}" ${outputFileName}\n`;
        await ffmpeg.exec(['-i', safeInputFileName, outputFileName]);
        logDiv.textContent += `FFmpeg execution finished.\n`;

        logDiv.textContent += `Reading ${outputFileName} from virtual filesystem...\n`;
        const data = await ffmpeg.readFile(outputFileName);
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
            await ffmpeg.deleteFile(safeInputFileName);
            await ffmpeg.deleteFile(outputFileName);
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
        // Do not re-enable convertBtn here, wait for new file selection
    }
});

// Initial setup
audioFileInput.disabled = true; // Keep disabled until FFmpeg loads
convertBtn.disabled = true; // Keep disabled until file selected AND FFmpeg loaded
loadFFmpeg(); // Start loading FFmpeg