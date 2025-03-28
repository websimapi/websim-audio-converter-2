// Access createFFmpeg and fetchFile from the global FFmpeg object
// provided by ffmpeg.min.js when loaded via a regular <script> tag.
const { createFFmpeg, fetchFile } = FFmpeg;

const audioFileInput = document.getElementById('audioFile');
const convertBtn = document.getElementById('convertBtn');
const statusDiv = document.getElementById('status');
const downloadLink = document.getElementById('downloadLink');

let ffmpeg;
let selectedFile = null;

async function loadFFmpeg() {
    statusDiv.textContent = 'Loading ffmpeg-core.js... This might take a moment.';
    try {
        ffmpeg = createFFmpeg({ log: true });
        await ffmpeg.load();
        statusDiv.textContent = 'FFmpeg loaded. Please select an audio file.';
        audioFileInput.disabled = false; // Enable file input after loading
    } catch (error) {
        console.error('Error loading FFmpeg:', error);
        statusDiv.textContent = 'Failed to load FFmpeg. Please refresh the page.';
        // Keep file input disabled if FFmpeg fails to load
    }
}

audioFileInput.addEventListener('change', (event) => {
    selectedFile = event.target.files[0];
    if (selectedFile && ffmpeg && ffmpeg.isLoaded()) { // Check if ffmpeg is loaded
        convertBtn.disabled = false;
        statusDiv.textContent = `Selected file: ${selectedFile.name}`;
        downloadLink.style.display = 'none'; // Hide previous download link
        downloadLink.href = ''; // Clear previous blob URL
    } else if (!ffmpeg || !ffmpeg.isLoaded()){
         statusDiv.textContent = 'FFmpeg is still loading or failed to load. Please wait or refresh.';
         convertBtn.disabled = true;
    } else {
        convertBtn.disabled = true;
        statusDiv.textContent = 'Please select an audio file.';
    }
});

convertBtn.addEventListener('click', async () => {
    if (!selectedFile || !ffmpeg || !ffmpeg.isLoaded()) {
        statusDiv.textContent = 'Please select a file first or wait for FFmpeg to load.';
        return;
    }

    convertBtn.disabled = true;
    audioFileInput.disabled = true; // Disable input during conversion
    statusDiv.textContent = 'Converting... This might take some time depending on the file size.';

    try {
        const inputFileName = selectedFile.name;
        const outputFileName = inputFileName.substring(0, inputFileName.lastIndexOf('.')) + '.mp3';

        ffmpeg.FS('writeFile', inputFileName, await fetchFile(selectedFile));

        // Run FFmpeg command: -i inputFileName outputFileName.mp3
        await ffmpeg.run('-i', inputFileName, outputFileName);

        const data = ffmpeg.FS('readFile', outputFileName);

        // Create a Blob from the data
        const blob = new Blob([data.buffer], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);

        // Update the download link
        downloadLink.href = url;
        downloadLink.download = outputFileName;
        downloadLink.style.display = 'inline-block';
        statusDiv.textContent = 'Conversion successful! Click the link below to download.';

        // Clean up filesystem
        ffmpeg.FS('unlink', inputFileName);
        ffmpeg.FS('unlink', outputFileName);

    } catch (error) {
        console.error('Error during conversion:', error);
        statusDiv.textContent = 'An error occurred during conversion. Check the console for details.';
    } finally {
        // Re-enable controls regardless of success or failure
        // Keep convertBtn disabled until a new file is potentially selected
        // convertBtn.disabled = false;
        audioFileInput.disabled = false; // Re-enable file input
        // Reset selected file state to force re-selection for another conversion
        selectedFile = null;
        audioFileInput.value = ''; // Clear the file input display
        convertBtn.disabled = true; // Disable convert button until new file selected
    }
});

// Initialize FFmpeg when the script loads
audioFileInput.disabled = true; // Disable file input initially
loadFFmpeg();