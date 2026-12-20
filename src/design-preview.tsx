import React from 'react';
import ReactDOM from 'react-dom/client';
import DesignPrototype from './DesignPrototype';
import { ErrorBoundary } from './components/ErrorBoundary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <DesignPrototype />
    </ErrorBoundary>
  </React.StrictMode>
);
