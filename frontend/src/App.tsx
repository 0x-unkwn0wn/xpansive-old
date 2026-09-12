export function App() {
  return (
    <main className="construction-page">
      <div className="construction-glow" aria-hidden="true" />
      <header className="construction-brand" aria-label="Xpansive">
        <img src="/brand/xpansive-mark.svg" alt="" />
        <span>XPANSIVE</span>
      </header>
      <section className="construction-content" aria-labelledby="construction-title">
        <p className="construction-status"><span aria-hidden="true" />Sitio en construcción</p>
        <h1 id="construction-title">En honor a 2d2ki2</h1>
        <div className="construction-dedication">
          <p>Este sitio está dedicado a <strong>2d2ki2</strong>, compañero, amigo y parte de una historia que merece permanecer.</p>
          <p>Por los momentos compartidos, las conversaciones, las risas y todo aquello que dejó huella en quienes tuvimos la suerte de coincidir con él.</p>
          <p>Que este pequeño rincón sirva para mantener presente su recuerdo y como homenaje a todo lo que significó.</p>
          <p className="construction-closing">Siempre presente, 2d2ki2.</p>
        </div>
      </section>
      <footer className="construction-footer"><span>Próximamente</span><span aria-hidden="true">∞</span></footer>
    </main>
  );
}
