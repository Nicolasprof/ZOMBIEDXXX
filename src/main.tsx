import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Mount the React application into the root element. Using strict mode
// helps catch potential issues during development but has no effect
// in production builds.
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);