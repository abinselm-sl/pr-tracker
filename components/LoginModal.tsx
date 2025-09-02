import React, { useState } from 'react';

interface LoginModalProps {
  onLogin: (name: string) => boolean;
}

const LoginModal: React.FC<LoginModalProps> = ({ onLogin }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName) {
      const success = onLogin(trimmedName);
      if (!success) {
          setError('Access denied. Please enter a valid user name.');
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-75 z-50 flex justify-center items-center font-sans">
      <div className="bg-white rounded-lg shadow-2xl p-8 m-4 max-w-sm w-full">
        <h2 className="text-2xl font-bold mb-4 text-gray-900">Welcome to the Tracker</h2>
        <p className="text-gray-600 mb-6">Please enter your name to start your session. This will be visible to others using the app.</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="userName" className="sr-only">Your Name</label>
          <input
            id="userName"
            type="text"
            value={name}
            onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
            }}
            placeholder="Your Name"
            className={`w-full px-4 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 mb-4 ${
                error 
                ? 'border-red-500 focus:ring-red-500' 
                : 'border-gray-300 focus:ring-blue-500'
            }`}
            autoFocus
            aria-invalid={!!error}
            aria-describedby={error ? 'user-name-error' : undefined}
          />
          {error && (
              <p id="user-name-error" className="text-red-600 text-sm mb-4 -mt-2" role="alert">
                  {error}
              </p>
          )}
          <button
            type="submit"
            disabled={!name.trim()}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow disabled:bg-blue-300 disabled:cursor-not-allowed"
          >
            Start Session
          </button>
        </form>
      </div>
    </div>
  );
};

export default LoginModal;