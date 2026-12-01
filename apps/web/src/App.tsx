import { VERSION } from '@localize-lab/core';

export default function App() {
  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: 720, margin: '4rem auto', padding: '0 1rem' }}>
      <h1>LocalizeLab</h1>
      <p>Local-first i18n workbench — core engine v{VERSION}</p>
      <p>Health tree, locale diff, grid editor and one-click edits are coming in later steps.</p>
    </main>
  );
}
