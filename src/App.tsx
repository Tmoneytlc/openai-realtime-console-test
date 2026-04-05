import { useState } from 'react';
import { ConsolePage } from './pages/ConsolePage';
import { ConstructionEstimatorPage } from './pages/ConstructionEstimatorPage';
import './App.scss';

type Page = 'console' | 'estimator';

function App() {
  const [page, setPage] = useState<Page>('estimator');

  return (
    <div data-component="App">
      <nav className="app-nav">
        <button
          className={page === 'estimator' ? 'active' : ''}
          onClick={() => setPage('estimator')}
        >
          🏗️ Construction Estimator
        </button>
        <button
          className={page === 'console' ? 'active' : ''}
          onClick={() => setPage('console')}
        >
          🎙️ Voice Console
        </button>
      </nav>
      <div className="page-content">
        {page === 'estimator' ? <ConstructionEstimatorPage /> : <ConsolePage />}
      </div>
    </div>
  );
}

export default App;
