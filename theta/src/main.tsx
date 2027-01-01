import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary, installGlobalErrorOverlay } from './components/FatalError';
import 'katex/dist/katex.min.css';
import './index.css';

installGlobalErrorOverlay();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
