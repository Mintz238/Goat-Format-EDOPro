import React from 'react';

/** What stands on the screen until the game's data is there; index.html draws the same before the script runs. */
export const BootScreen: React.FC = () => (
  <div className="boot">
    <b>
      CLASSIC <i>GOAT PRO</i>
    </b>
    <span />
  </div>
);

/** A page that breaks must never leave an empty window: say so, and let the player open the game again. */
export class CrashGuard extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('page broke', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const vi = document.documentElement.lang !== 'en';
    return (
      <div className="boot broke" role="alert">
        <b>{vi ? 'Trang này vừa bị lỗi' : 'This page just broke'}</b>
        <p>{vi ? 'Tiến trình đã được lưu. Mở lại game để chơi tiếp.' : 'Your progress is saved. Open the game again and carry on.'}</p>
        <button data-crash="reload" onClick={() => (window.goatAPI?.reloadLobby ? window.goatAPI.reloadLobby() : location.reload())}>
          {vi ? 'Mở lại game' : 'Open the game again'}
        </button>
        <small>{String(error.message || error).slice(0, 220)}</small>
      </div>
    );
  }
}
