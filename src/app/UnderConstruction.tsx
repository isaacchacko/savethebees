/** A page that isn't built yet, said by an old Windows-style dialog. Its OK goes back up a level. */
export default function UnderConstruction({ back }: { back: string }) {
  return (
    <div className="dialog" role="alertdialog" aria-labelledby="dialog-title" aria-describedby="dialog-text">
      <div className="dialog-bar">
        <span id="dialog-title">Under construction</span>
        <span className="dialog-controls" aria-hidden="true">
          <span className="dialog-minimize" />
          <span>□</span>
          <span>×</span>
        </span>
      </div>
      <div className="dialog-body">
        <svg className="dialog-icon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <path d="M16 2 31 29H1Z" fill="#ffd800" stroke="#000" strokeWidth="1.5" strokeLinejoin="miter" />
          <rect x="14.5" y="10" width="3" height="11" fill="#000" />
          <rect x="14.5" y="23" width="3" height="3" fill="#000" />
        </svg>
        <p id="dialog-text">
          This page is under construction.
          <br />
          Please check back later.
        </p>
      </div>
      <div className="dialog-progress" aria-hidden="true">
        <span />
      </div>
      <div className="dialog-actions">
        <a className="dialog-button" href={back}>
          OK
        </a>
      </div>
    </div>
  )
}
