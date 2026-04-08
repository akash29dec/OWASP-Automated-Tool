import React, { useState } from 'react';
import Dashboard from './components/Dashboard';
import DisclaimerModal from './components/DisclaimerModal';
import './index.css';

function App() {
  const [authorized, setAuthorized] = useState(false);

  return (
    <>
      {!authorized && (
        <DisclaimerModal onAccept={() => setAuthorized(true)} />
      )}
      <Dashboard />
    </>
  );
}

export default App;
