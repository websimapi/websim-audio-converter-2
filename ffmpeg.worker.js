// FFmpeg Worker implementation
self.importScripts('/ffmpeg.min.js', '/ffmpeg-core.min.js');

// Create a custom FFmpeg instance that works in a Web Worker context
const ffmpeg = (() => {
  const { createFFmpeg } = FFmpegWASM;
  const instance = createFFmpeg({
    log: true,
    corePath: '/ffmpeg-core.min.js'
  });
  
  return instance;
})();

// Track if ffmpeg is loaded
let ffmpegLoaded = false;

self.onmessage = async function(e) {
  const { type, data, id } = e.data;
  
  try {
    switch (type) {
      case 'load':
        if (!ffmpegLoaded) {
          // Set up logger
          ffmpeg.setLogger((message) => {
            self.postMessage({ type: 'log', data: message });
          });
          
          // Set up progress handler
          ffmpeg.setProgress((progress) => {
            self.postMessage({ type: 'progress', data: progress });
          });
          
          // Load ffmpeg
          await ffmpeg.load();
          ffmpegLoaded = true;
          
          self.postMessage({ type: 'loaded', id, success: true });
        } else {
          self.postMessage({ type: 'loaded', id, success: true });
        }
        break;
        
      case 'exec':
        if (!ffmpegLoaded) throw new Error('FFmpeg not loaded');
        const result = await ffmpeg.run(...data.args);
        self.postMessage({ type: 'exec', id, data: result });
        break;
        
      case 'writeFile':
        if (!ffmpegLoaded) throw new Error('FFmpeg not loaded');
        await ffmpeg.writeFile(data.path, data.fileData);
        self.postMessage({ type: 'writeFile', id, success: true });
        break;
        
      case 'readFile':
        if (!ffmpegLoaded) throw new Error('FFmpeg not loaded');
        const fileData = await ffmpeg.readFile(data.path, data.encoding);
        self.postMessage({ type: 'readFile', id, data: fileData });
        break;
        
      case 'deleteFile':
        if (!ffmpegLoaded) throw new Error('FFmpeg not loaded');
        await ffmpeg.deleteFile(data.path);
        self.postMessage({ type: 'deleteFile', id, success: true });
        break;
        
      default:
        throw new Error(`Unknown command: ${type}`);
    }
  } catch (error) {
    self.postMessage({ type: 'error', id, error: error.message });
  }
};