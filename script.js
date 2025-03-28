// Use createFFmpeg from the global FFmpegWASM object provided by the UMD script
// loaded in index.html (ffmpeg.min.js)
// FFmpegWASM should contain { FFmpeg: Class, FFFSType: Enum }
// FFmpegUtil should contain { fetchFile: Function }
const { FFmpeg } = FFmpegWASM; // Get the FFmpeg class constructor
const { fetchFile } = FFmpegUtil; // Get fetchFile from FFmpegUtil global

const audioFileInput = document.getElementById('audioFile');
const convertBtn = document.getElementById('convertBtn');
const statusDiv = document.getElementById('status');
const downloadLink = document.getElementById('downloadLink');
const logDiv = document.getElementById('log');

let ffmpeg = null;
let selectedFile = null;

// --- Configuration ---
// Use a CORS proxy for loading core assets.
// Choose one proxy URL:
const PROXY_URL = 'https://corsproxy.io/?';
// const PROXY_URL = 'https://api.allorigins.win/raw?url='; // Alternative proxy
// const PROXY_URL = 'https://thingproxy.freeboard.io/fetch/';
// Note: proxy.cors.sh requires an API key and is not used here.

// Update CORE_VERSION to match the version compatible with your ffmpeg.min.js
// Usually the library and core versions should be aligned.
// If ffmpeg.min.js is v0.12.6, then core should likely be v0.12.6 too.
const CORE_VERSION = '0.12.6'; // Ensure this matches the expected core version for your ffmpeg.min.js
const CORE_BASE_URL = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/umd/`;

// Construct the full URLs using the selected proxy
const CORE_URL = `${PROXY_URL}${CORE_BASE_URL}ffmpeg-core.js`;
const WASM_URL = `${PROXY_URL}${CORE_BASE_URL}ffmpeg-core.wasm`;
const WORKER_URL = `${PROXY_URL}${CORE_BASE_URL}ffmpeg-core.worker.js`;
// --- End Configuration ---


async function loadFFmpeg() {
    statusDiv.textContent = 'Initializing FFmpeg instance...';
    logDiv.textContent = 'Initializing...\n'; // Clear and add initial message
    try {
        logDiv.textContent += `Attempting to load FFmpeg core via proxy: ${PROXY_URL}\n`;
        logDiv.textContent += `Core URL: ${CORE_URL}\n`;

        // Check if FFmpegWASM object exists from the UMD script
        if (typeof FFmpegWASM === 'undefined') {
             throw new Error("FFmpegWASM global object not found. Check if ffmpeg.min.js loaded correctly.");
        }
        // Check if the FFmpeg class exists on FFmpegWASM
        if (typeof FFmpegWASM.FFmpeg === 'undefined') { // Access FFmpeg class via FFmpegWASM.FFmpeg
            throw new Error("FFmpeg class not found on FFmpegWASM object. The UMD script might be incompatible or corrupted.");
        }
         // Check if FFmpegUtil object exists and has fetchFile
        if (typeof FFmpegUtil === 'undefined' || typeof FFmpegUtil.fetchFile === 'undefined') {
            throw new Error("FFmpegUtil or FFmpegUtil.fetchFile not found. Check if util.min.js loaded correctly.");
        }

        // Instantiate the FFmpeg class using 'new'
        ffmpeg = new FFmpegWASM.FFmpeg({ // Use the class directly from FFmpegWASM
            log: true, // Enable logging from ffmpeg-core
            // Pass the proxied URLs for core assets
            coreURL: CORE_URL,
            wasmURL: WASM_URL,
            workerURL: WORKER_URL,
        });

        logDiv.textContent += 'FFmpeg instance created.\n';

        // Setup logger and progress handlers using 'on' method
        ffmpeg.on('log', ({ type, message }) => {
            // Ensure message is a string before appending
            const logMessage = typeof message === 'string' ? message : JSON.stringify(message);
            logDiv.textContent += `[${type || 'info'}] ${logMessage}\n`;
            logDiv.scrollTop = logDiv.scrollHeight; // Auto-scroll
        });

        ffmpeg.on('progress', ({ progress, time }) => {
            // Progress is reported from 0 to 1
            if (progress >= 0 && progress <= 1) {
                const percentage = Math.round(progress * 100);
                // Time is in microseconds, convert to seconds
                const timeStr = time ? `(Time: ${Math.round(time / 1000000)}s)` : '';
                statusDiv.textContent = `Converting... ${percentage}% ${timeStr}`;
            } else {
                 // Sometimes progress might be negative or > 1 during setup/finalization
                 // Provide a generic message or handle specific negative values if needed
                statusDiv.textContent = `Converting... (Processing)`;
            }
        });

        statusDiv.textContent = 'Loading ffmpeg-core (via proxy)... This might take a moment.';
        logDiv.textContent += 'Calling ffmpeg.load()...\n';

        // If loading hangs here, it's often due to:
        // 1. The CORS proxy being down or blocking the request.
        // 2. Incorrect core/wasm/worker URLs.
        // 3. Browser compatibility issues or security restrictions (COOP/COEP headers - *less likely* when using proxy, but possible).
        await ffmpeg.load();

        logDiv.textContent += 'ffmpeg.load() process finished.\n';

        // Use the loaded property (boolean) or isLoaded() method if available
        const isLoaded = ffmpeg.loaded || (typeof ffmpeg.isLoaded === 'function' && ffmpeg.isLoaded());

        if (isLoaded) {
            logDiv.textContent += 'FFmpeg successfully loaded!\n';
            statusDiv.textContent = 'FFmpeg loaded. Please select an audio file.';
            audioFileInput.disabled = false;
        } else {
            // Should not happen if await ffmpeg.load() resolves without error, but check just in case
            throw new Error("ffmpeg.load() completed but FFmpeg is not marked as loaded.");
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
        logDiv.textContent += `- CORS Proxy Issue: The proxy (${PROXY_URL}) might be down, rate-limiting, or blocking requests. Try a different proxy URL in script.js.\n`;
        logDiv.textContent += `- Network error: Check if the proxied core/wasm/worker files loaded successfully in the browser's Network tab.\n`;
        logDiv.textContent += `- Mismatched Versions: Ensure CORE_VERSION (${CORE_VERSION}) matches the version expected by your ffmpeg.min.js.\n`;
        logDiv.textContent += `- Browser issues: Check the browser console for other errors (e.g., security policy violations).\n`;
        logDiv.textContent += `- Ad Blockers: Sometimes ad blockers interfere with proxy services or CDN requests.\n`;
        logDiv.textContent += `Attempted to load core from: ${CORE_URL}\n`;
    }
}

audioFileInput.addEventListener('change', (event) => {
    selectedFile = event.target.files[0];
    const isLoaded = ffmpeg?.loaded || (typeof ffmpeg?.isLoaded === 'function' && ffmpeg.isLoaded());
    if (selectedFile && ffmpeg && isLoaded) {
        convertBtn.disabled = false;
        statusDiv.textContent = `Selected file: ${selectedFile.name}`;
        downloadLink.style.display = 'none';
        downloadLink.href = '';
        // logDiv.textContent = ''; // Keep load logs visible
    } else if (!ffmpeg || !isLoaded){
         statusDiv.textContent = 'FFmpeg is still loading or failed to load. Please wait or check logs.';
         convertBtn.disabled = true;
    } else {
        convertBtn.disabled = true;
        statusDiv.textContent = 'Please select an audio file.';
    }
});

convertBtn.addEventListener('click', async () => {
    const isLoaded = ffmpeg?.loaded || (typeof ffmpeg?.isLoaded === 'function' && ffmpeg.isLoaded());
    if (!selectedFile || !ffmpeg || !isLoaded) {
        statusDiv.textContent = 'Please select a file first or wait for FFmpeg to load properly.';
        return;
    }

    convertBtn.disabled = true;
    audioFileInput.disabled = true;
    statusDiv.textContent = 'Starting conversion... Reading file...';
    logDiv.textContent += '\n--- Conversion Log ---\n'; // Append to existing logs

    try {
        const inputFileName = selectedFile.name;
        // Sanitize filename slightly for FFmpeg
        const safeInputFileName = inputFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const baseName = safeInputFileName.substring(0, safeInputFileName.lastIndexOf('.')) || safeInputFileName;
        const outputFileName = `${baseName}_converted.mp3`;

        logDiv.textContent += `Input file: ${safeInputFileName}\n`;
        logDiv.textContent += `Output file: ${outputFileName}\n`;

        // Use fetchFile from FFmpegUtil to read the file data
        logDiv.textContent += `Reading ${safeInputFileName} using fetchFile...\n`;
        const fileData = await fetchFile(selectedFile); // Use the imported fetchFile
        logDiv.textContent += `Read complete. Size: ${fileData.byteLength} bytes.\n`;

        logDiv.textContent += `Writing ${safeInputFileName} to virtual filesystem using writeFile...\n`;
        // Use the writeFile method available on the ffmpeg instance
        await ffmpeg.writeFile(safeInputFileName, fileData);
        logDiv.textContent += `Write complete.\n`;

        logDiv.textContent += `Executing FFmpeg command: -i "${safeInputFileName}" ${outputFileName}\n`;
        statusDiv.textContent = 'Converting... (Executing FFmpeg)'; // Update status before potentially long exec

        // Use the exec method (common in v0.11+)
        await ffmpeg.exec(['-i', safeInputFileName, outputFileName]);
        logDiv.textContent += `FFmpeg execution finished.\n`;

        statusDiv.textContent = 'Conversion complete. Reading output file...';
        logDiv.textContent += `Reading ${outputFileName} from virtual filesystem using readFile...\n`;
        const data = await ffmpeg.readFile(outputFileName); // Returns Uint8Array
        logDiv.textContent += `Read complete (${data.length} bytes).\n`;

        const blob = new Blob([data.buffer], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);

        downloadLink.href = url;
        downloadLink.download = outputFileName;
        downloadLink.style.display = 'inline-block';
        statusDiv.textContent = 'Conversion successful! Click the link below to download.';
        logDiv.textContent += `\nConversion successful! Output ready for download.\n`;

        // Clean up virtual filesystem using deleteFile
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
        // Clear the file input visually ONLY if it exists
        if (audioFileInput) {
            audioFileInput.value = '';
        }
        convertBtn.disabled = true; // Keep convert disabled until a new file is selected
        // Do not re-enable convertBtn here, wait for new file selection
    }
});

// Initial setup
if (audioFileInput) audioFileInput.disabled = true; // Keep disabled until FFmpeg loads
if (convertBtn) convertBtn.disabled = true; // Keep disabled until file selected AND FFmpeg loaded
loadFFmpeg(); // Start loading FFmpeg