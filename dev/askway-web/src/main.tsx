import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ProductPreferences } from './styles/ProductPreferences';
import App from './App';
import { AppProvider } from './state/AppContext';
import './styles/index.css';
import './styles/product.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('未找到根节点 #root');
}

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <ProductPreferences>
      <BrowserRouter>
        <AppProvider>
          <App />
        </AppProvider>
      </BrowserRouter>
    </ProductPreferences>
  </React.StrictMode>
);
