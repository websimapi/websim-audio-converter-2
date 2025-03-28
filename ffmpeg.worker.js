// FFmpeg Worker implementation
self.importScripts('/ffmpeg.min.js', '/ffmpeg-core.min.js');

const { createFFmpeg } = FFmpegWASM;
let ffmpeg = null;

self.onmessage = async function(e) {
  const { type, data, id } = e.data;
  
  try {
    switch (type) {
      case 'load':
        if (!ffmpeg) {
          ffmpeg = createFFmpeg();
          
          ffmpeg.setLogger((message) => {
            self.postMessage({ type: 'log', data: message });
          });
          
          ffmpeg.setProgress((progress) => {
            self.postMessage({ type: 'progress', data: progress });
          });
          
          await ffmpeg.load();
          
          self.postMessage({ type: 'loaded', id, success: true });
        } else {
          self.postMessage({ type: 'loaded', id, success: true });
        }
        break;
        
      case 'exec':
        if (!ffmpeg) throw new Error('FFmpeg not loaded');
        const result = await ffmpeg.run(data.args);
        self.postMessage({ type: 'exec', id, data: result });
        break;
        
      case 'writeFile':
        if (!ffmpeg) throw new Error('FFmpeg not loaded');
        await ffmpeg.writeFile(data.path, data.fileData);
        self.postMessage({ type: 'writeFile', id, success: true });
        break;
        
      case 'readFile':
        if (!ffmpeg) throw new Error('FFmpeg not loaded');
        const fileData = await ffmpeg.readFile(data.path, data.encoding);
        self.postMessage({ type: 'readFile', id, data: fileData });
        break;
        
      case 'deleteFile':
        if (!ffmpeg) throw new Error('FFmpeg not loaded');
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

