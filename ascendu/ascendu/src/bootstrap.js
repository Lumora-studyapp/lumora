// The shell in index.html remains available if Firebase or an imported module fails.
void import('./main.jsx').catch(error => {
  window.lumoraStartupFailed(error?.code === 'lumora/configuration' ? 'configuration' : 'startup');
});
