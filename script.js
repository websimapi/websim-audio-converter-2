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
    statusDiv.textContent = 'Loading ffmpeg-core.js... This might take a moment.';
    logDiv.textContent = '';
    try {
        ffmpeg = new FFmpeg();

        ffmpeg.on('log', ({ type, message }) => {
             logDiv.textContent += `${message}\n`; 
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
        await ffmpeg.load({ coreURL });

        statusDiv.textContent = 'FFmpeg loaded. Please select an audio file.';
        audioFileInput.disabled = false; 
    } catch (error) {
        console.error('Error loading FFmpeg:', error);
        statusDiv.textContent = 'Failed to load FFmpeg. Please refresh the page.';
        logDiv.textContent = `Error loading FFmpeg: ${error}\nMake sure ffmpeg-core.min.js is accessible at ${new URL(coreURL, document.baseURI).href}`;
    }
}

audioFileInput.addEventListener('change', (event) => {
    selectedFile = event.target.files[0];
    if (selectedFile && ffmpeg && ffmpeg.loaded) {
        convertBtn.disabled = false;
        statusDiv.textContent = `Selected file: ${selectedFile.name}`;
        downloadLink.style.display = 'none'; 
        downloadLink.href = ''; 
        logDiv.textContent = ''; 
    } else if (!ffmpeg || !ffmpeg.loaded){
         statusDiv.textContent = 'FFmpeg is still loading or failed to load. Please wait or refresh.';
         convertBtn.disabled = true;
    } else {
        convertBtn.disabled = true;
        statusDiv.textContent = 'Please select an audio file.';
    }
});

convertBtn.addEventListener('click', async () => {
    if (!selectedFile || !ffmpeg || !ffmpeg.loaded) {
        statusDiv.textContent = 'Please select a file first or wait for FFmpeg to load.';
        return;
    }

    convertBtn.disabled = true;
    audioFileInput.disabled = true; 
    statusDiv.textContent = 'Starting conversion...';
    logDiv.textContent = '--- Conversion Log ---\n'; 

    try {
        const inputFileName = selectedFile.name;
        const baseName = inputFileName.substring(0, inputFileName.lastIndexOf('.')) || inputFileName;
        const outputFileName = `${baseName}_converted.mp3`;

        const fileData = await getFileData(selectedFile);
        await ffmpeg.writeFile(inputFileName, fileData);

        await ffmpeg.exec(['-i', inputFileName, outputFileName]);

        const data = await ffmpeg.readFile(outputFileName);

        const blob = new Blob([data.buffer], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);

        downloadLink.href = url;
        downloadLink.download = outputFileName;
        downloadLink.style.display = 'inline-block';
        statusDiv.textContent = 'Conversion successful! Click the link below to download.';

        await ffmpeg.deleteFile(inputFileName);
        await ffmpeg.deleteFile(outputFileName);

    } catch (error) {
        console.error('Error during conversion:', error);
        statusDiv.textContent = 'An error occurred during conversion. Check the console/log for details.';
        logDiv.textContent += `\n--- ERROR ---\n ${error}`;
    } finally {
        audioFileInput.disabled = false; 
        selectedFile = null;
        audioFileInput.value = ''; 
        convertBtn.disabled = true; 
    }
});

audioFileInput.disabled = true; 
loadFFmpeg();