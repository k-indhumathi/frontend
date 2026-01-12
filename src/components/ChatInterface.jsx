import { useState, useRef, useEffect } from 'react';
import { sendChatMessage, sendChatMessageStream, downloadPdf } from '../services/api';
import './ChatInterface.css';

const ChatInterface = ({ isReady }) => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatePdf, setGeneratePdf] = useState(false);
  const [useRag, setUseRag] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || loading || !isReady) return;

    const userMessage = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    // Auto-detect if user wants generation (keywords like "generate", "create", "write")
    const generationKeywords = ["generate", "create", "write", "make", "prepare", "draft"];
    const wantsGeneration = generationKeywords.some(keyword => userMessage.toLowerCase().includes(keyword));
    const shouldUseRag = useRag && !wantsGeneration;

    try {
      // If PDF generation is needed, use non-streaming
      if (generatePdf) {
        const response = await sendChatMessage(userMessage, generatePdf, shouldUseRag);
        
      const assistantMessage = {
        role: 'assistant',
        content: response.answer,
        pdfUrl: response.pdf_url || null,
        pdfGenerated: response.pdf_generated || false,
        mode: response.mode || 'rag',
        citations: response.citations || null,
      };

        setMessages((prev) => [...prev, assistantMessage]);
        setLoading(false);
        inputRef.current?.focus();
        return;
      }

      // Use streaming for faster perceived response
      // Add empty assistant message that we'll update
      setMessages((prev) => [...prev, { role: 'assistant', content: '', mode: shouldUseRag ? 'rag' : 'generation' }]);
      
      const streamResponse = await sendChatMessageStream(
        userMessage,
        false,
        shouldUseRag,
        (chunk, fullResponse) => {
          // Update the last message with streaming content
          setMessages((prev) => {
            const newMessages = [...prev];
            newMessages[newMessages.length - 1] = {
              ...newMessages[newMessages.length - 1],
              content: fullResponse,
            };
            return newMessages;
          });
        }
      );
      
      // Update message with citations if available
      if (streamResponse && streamResponse.citations) {
        setMessages((prev) => {
          const newMessages = [...prev];
          if (newMessages.length > 0) {
            newMessages[newMessages.length - 1] = {
              ...newMessages[newMessages.length - 1],
              citations: streamResponse.citations,
            };
          }
          return newMessages;
        });
      }
    } catch (error) {
      const errorMessage = error.message || error.response?.data?.detail || 'Failed to get response';
      setMessages((prev) => {
        const newMessages = [...prev];
        // Remove the empty assistant message if it exists
        if (newMessages[newMessages.length - 1]?.content === '') {
          newMessages.pop();
        }
        return [...newMessages, { role: 'assistant', content: `Error: ${errorMessage}`, isError: true }];
      });
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const formatMessage = (content, citations = null) => {
    // Parse inline citations like [1], [2], [3] (ChatGPT style)
    const citationRegex = /\[(\d+)\]/g;
    const parts = [];
    let lastIndex = 0;
    let match;
    
    // Find all citation references
    const citationMatches = [];
    while ((match = citationRegex.exec(content)) !== null) {
      citationMatches.push({
        index: match.index,
        number: parseInt(match[1]),
        fullMatch: match[0]
      });
    }
    
    // Process content with citations
    if (citationMatches.length > 0) {
      citationMatches.forEach((citation, idx) => {
        // Add text before citation
        if (citation.index > lastIndex) {
          const textBefore = content.substring(lastIndex, citation.index);
          if (textBefore) {
            parts.push({ type: 'text', content: textBefore, key: `text-${idx}` });
          }
        }
        
        // Add citation
        parts.push({
          type: 'citation',
          number: citation.number,
          fullMatch: citation.fullMatch,
          key: `citation-${idx}`
        });
        
        lastIndex = citation.index + citation.fullMatch.length;
      });
      
      // Add remaining text
      if (lastIndex < content.length) {
        const remainingText = content.substring(lastIndex);
        if (remainingText) {
          parts.push({ type: 'text', content: remainingText, key: 'text-final' });
        }
      }
    } else {
      // No citations found, just return text
      parts.push({ type: 'text', content: content, key: 'text-only' });
    }
    
    // Render parts with formatting
    const formatted = [];
    parts.forEach((part, partIdx) => {
      if (part.type === 'citation') {
        const citationInfo = citations?.find(c => c.id === part.number);
        formatted.push(
          <span
            key={part.key}
            className="inline-citation"
            title={citationInfo ? `${citationInfo.source}${citationInfo.page ? `, Page ${citationInfo.page}` : ''}` : ''}
          >
            {part.fullMatch}
          </span>
        );
      } else {
        // Format text with markdown and line breaks
        const lines = part.content.split('\n');
        lines.forEach((line, i) => {
          if (line.startsWith('```')) {
            formatted.push(<div key={`${part.key}-${i}`} className="code-block">{line}</div>);
          } else if (line.includes('**')) {
            // Format markdown bold
            const lineParts = line.split(/(\*\*.*?\*\*)/g);
            formatted.push(
              <div key={`${part.key}-${i}`}>
                {lineParts.map((linePart, j) => {
                  if (linePart.startsWith('**') && linePart.endsWith('**')) {
                    const keyword = linePart.slice(2, -2);
                    return <mark key={j} className="highlighted-keyword">{keyword}</mark>;
                  }
                  return <span key={j}>{linePart}</span>;
            })}
          </div>
        );
          } else {
            formatted.push(<div key={`${part.key}-${i}`}>{line || <br />}</div>);
          }
        });
      }
    });
    
    return formatted;
  };

  return (
    <div className="chat-interface">
      <div className="chat-header">
        <h2>{useRag ? 'Chat with Document' : 'Creative Generation'}</h2>
        <div className="header-controls">
          <label className="toggle-control">
            <input
              type="checkbox"
              checked={useRag}
              onChange={(e) => setUseRag(e.target.checked)}
            />
            <span>Use Document</span>
          </label>
          <label className="toggle-control">
            <input
              type="checkbox"
              checked={generatePdf}
              onChange={(e) => setGeneratePdf(e.target.checked)}
            />
            <span>Generate PDF</span>
          </label>
        </div>
      </div>

      <div className="messages-container">
        {messages.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">💬</div>
            <p>Start a conversation with your document</p>
            <p className="empty-hint">Ask questions about the uploaded document</p>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} className={`message ${msg.role} ${msg.isError ? 'error' : ''}`}>
              <div className="message-content">
                {formatMessage(msg.content, msg.citations)}
              </div>
              {msg.citations && msg.citations.length > 0 && (
                <div className="citations">
                  <div className="citations-header">📚 Sources:</div>
                  {msg.citations.map((citation, citIdx) => (
                    <div key={citIdx} className="citation-item">
                      <span className="citation-number">[{citation.id}]</span>
                      <span className="citation-source">
                        {citation.source}
                        {citation.page && <span className="citation-page">, Page {citation.page}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {msg.pdfGenerated && msg.pdfUrl && (
                <div className="pdf-download">
                  <a
                    href={downloadPdf(msg.pdfUrl.split('/').pop())}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pdf-link"
                  >
                    📄 Download PDF
                  </a>
                </div>
              )}
            </div>
          ))
        )}
        {loading && (
          <div className="message assistant loading">
            <div className="message-content">
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-container">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={isReady 
            ? (useRag ? "Ask a question about your document..." : "Ask me to generate or create content...") 
            : "Upload a document first to start chatting"}
          disabled={!isReady || loading}
          className="chat-input"
          rows="3"
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || loading || !isReady}
          className="send-button"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </div>
    </div>
  );
};

export default ChatInterface;
