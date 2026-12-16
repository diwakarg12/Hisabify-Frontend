import React from 'react';
import { ToastContainer } from 'react-toastify';
import { useTheme } from './useTheme';

// Toasts follow the app theme (#11).
const ThemedToasts = () => {
  const { theme } = useTheme();
  return <ToastContainer position="top-center" autoClose={3000} theme={theme} />;
};

export default ThemedToasts;
