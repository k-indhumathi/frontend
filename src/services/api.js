import axios from 'axios';

const API_BASE_URL = 'http://127.0.0.1:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// File upload
export const uploadFile = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await api.post('/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  return response.data;
};

// Chat with document (streaming)
export const sendChatMessageStream = async (query, generatePdf = false, useRag = true, onChunk) => {
  const response = await fetch(`${API_BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query,
      generate_pdf: generatePdf,
      use_rag: useRag,
      stream: true,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to get response');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullResponse = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.error) {
            throw new Error(data.error);
          }
          if (data.chunk) {
            fullResponse += data.chunk;
            if (onChunk) {
              onChunk(data.chunk, fullResponse);
            }
          }
              if (data.done) {
                return {
                  answer: data.full_response || fullResponse,
                  mode: useRag ? 'rag' : 'generation',
                  citations: data.citations || null,
                };
              }
        } catch (e) {
          console.error('Error parsing SSE data:', e);
        }
      }
    }
  }

  return {
    answer: fullResponse,
    mode: useRag ? 'rag' : 'generation',
  };
};

// Chat with document (non-streaming, for PDF generation)
export const sendChatMessage = async (query, generatePdf = false, useRag = true) => {
  const response = await api.post('/chat', {
    query,
    generate_pdf: generatePdf,
    use_rag: useRag,
    stream: false,
  });
  
  return response.data;
};

// Generate PDF from content
export const generatePdf = async (content, filename = null) => {
  const response = await api.post('/generate-pdf', {
    content,
    filename,
  });
  
  return response.data;
};

// Download PDF
export const downloadPdf = (filename) => {
  return `${API_BASE_URL}/download-pdf/${filename}`;
};

// Search for keyword in document
export const searchKeyword = async (keyword) => {
  const response = await api.post('/search-keyword', {
    keyword,
  });
  return response.data;
};

// Search for multiple keywords
export const searchKeywords = async (keywords) => {
  const response = await api.post('/search-keywords', {
    keywords,
  });
  return response.data;
};

// Get chat history
export const getChatHistory = async (skip = 0, limit = 50) => {
  const response = await api.get(`/chat-history?skip=${skip}&limit=${limit}`);
  return response.data;
};

// Get documents
export const getDocuments = async () => {
  const response = await api.get('/documents');
  return response.data;
};

export default api;
