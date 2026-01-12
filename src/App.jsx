import { useState } from 'react';
import FileUpload from './components/FileUpload';
import ChatInterface from './components/ChatInterface';
import './App.css';

function App() {
  const [fileUploaded, setFileUploaded] = useState(false);

  const handleUploadSuccess = () => {
    setFileUploaded(true);
  };

  const handleUploadError = () => {
    setFileUploaded(false);
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <h1>📚 Chat with Files</h1>
          <p>Upload documents and chat with AI-powered assistant</p>
        </div>
      </header>

      <main className="app-main">
        <div className="container">
          {!fileUploaded ? (
            <FileUpload
              onUploadSuccess={handleUploadSuccess}
              onUploadError={handleUploadError}
            />
          ) : (
            <div className="chat-section">
              <ChatInterface isReady={fileUploaded} />
              <button
                onClick={() => setFileUploaded(false)}
                className="upload-new-button"
              >
                Upload New Document
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="app-footer">
        <p>Powered by LangChain & FastAPI</p>
      </footer>
    </div>
  );
}

export default App;
