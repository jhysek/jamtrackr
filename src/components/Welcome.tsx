import { FilePlus2, FolderOpen } from 'lucide-react';
import { Modal } from './Modal';

export function Welcome({ onStart, onOpen, onClose }: {
  onStart: () => void; onOpen: () => void; onClose: () => void;
}) {
  return <Modal title={<img src="/jam-trackr.svg" alt="jam.trackr" width="220" height="40"/>} wide className="welcome-modal" onClose={onClose}>
    <div className="welcome-art" aria-hidden="true">
      <div className="welcome-orbit"/>
      <div className="welcome-sun"/>
      <div className="welcome-grid"/>
      <div className="welcome-wave">
        {[14, 24, 40, 64, 84, 60, 34, 18, 30, 52, 74, 92, 68, 44, 24, 14, 28, 48, 32, 16].map((height, index) =>
          <span key={index} style={{ height }}/>) }
      </div>
    </div>
    <div className="welcome-content">
      <h3>Music for your next game.</h3>
      <p>A simple tracker for game jam music making.</p>
      <div className="welcome-actions">
        <button className="button primary" onClick={onStart}><FilePlus2 size={17}/>Start new project</button>
        <button className="button secondary" onClick={onOpen}><FolderOpen size={17}/>Open a .trackr file</button>
      </div>
    </div>
  </Modal>;
}
