import { Component, type ReactNode } from 'react';

/** 思わぬ不具合で画面が作れなくても、真っ白のまま止まらないようにする */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="shell">
        <main className="crash" role="alert">
          <h1>画面を表示できませんでした</h1>
          <p>記録は残っています。開きなおすと、続きから遊べます。</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              location.hash = '#/';
              location.reload();
            }}
          >
            開きなおす
          </button>
        </main>
      </div>
    );
  }
}
