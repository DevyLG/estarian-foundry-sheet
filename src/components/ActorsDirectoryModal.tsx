import React, { useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Plus,
  Send,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { CharacterSheet } from '../types/character.ts';
import type { ActorSummary, DesktopSettings, DesktopStatus } from '../engine/desktopBridge.ts';

interface ActorsDirectoryModalProps {
  currentChar: CharacterSheet;
  actors: ActorSummary[];
  desktopStatus: DesktopStatus | null;
  settings: DesktopSettings;
  storagePersisted?: boolean;
  canInstallPwa?: boolean;
  canSaveToFolder?: boolean;
  onInstallPwa?: () => void;
  onSaveAllToFolder?: () => void;
  onSelectActor: (id: string) => void;
  onCreateNewActor: (name: string) => void;
  onDuplicateCurrent: () => void;
  onDeleteActor: (id: string) => void;
  onExportFoundryJson: () => void;
  onExportNativeJson: () => void;
  onSaveSettings: (patch: Partial<DesktopSettings>) => void;
  onTestDiscord: () => void;
  onOpenDataFolder: () => void;
  onClose: () => void;
}

export const ActorsDirectoryModal: React.FC<ActorsDirectoryModalProps> = ({
  currentChar,
  actors,
  desktopStatus,
  settings,
  storagePersisted,
  canInstallPwa,
  canSaveToFolder,
  onInstallPwa,
  onSaveAllToFolder,
  onSelectActor,
  onCreateNewActor,
  onDuplicateCurrent,
  onDeleteActor,
  onExportFoundryJson,
  onExportNativeJson,
  onSaveSettings,
  onTestDiscord,
  onOpenDataFolder,
  onClose,
}) => {
  const [tab, setTab] = useState<'actors' | 'settings'>('actors');
  const [newActorName, setNewActorName] = useState('');
  const [webhookUrl, setWebhookUrl] = useState(settings.discordWebhookUrl);
  const [autoSend, setAutoSend] = useState(settings.discordAutoSend);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActorName.trim()) return;
    onCreateNewActor(newActorName.trim());
    setNewActorName('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Users size={18} /> Foundry Actors Directory &amp; Desktop Settings
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'actors' ? 'btn-gold' : ''}`}
              onClick={() => setTab('actors')}
            >
              <Users size={12} /> Actors Directory ({actors.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'settings' ? 'btn-gold' : ''}`}
              onClick={() => setTab('settings')}
            >
              <Settings size={12} /> App Data &amp; Discord Webhook
            </button>
          </div>

          {tab === 'actors' && (
            <>
              <div
                style={{
                  padding: '9px 11px',
                  borderRadius: 7,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: 12 }}>
                  <strong>Active Actor:</strong> {currentChar.name} (Level {currentChar.level} {currentChar.subclassName}{' '}
                  {currentChar.className})
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-gold" onClick={onExportFoundryJson}>
                    <Download size={12} /> Export Foundry VTT Actor JSON
                  </button>
                  <button type="button" className="btn btn-sm" onClick={onExportNativeJson}>
                    <Download size={12} /> Backup Sheet JSON
                  </button>
                  <button type="button" className="btn btn-sm" onClick={onDuplicateCurrent}>
                    <Copy size={12} /> Duplicate
                  </button>
                </div>
              </div>

              {/* Saved Actors List */}
              <div className="entity-list">
                {actors.map((a) => {
                  const isCurrent = a.id === currentChar.id;
                  return (
                    <div key={a.id} className={`entity-card ${isCurrent ? 'active-highlight' : ''}`}>
                      <div className="entity-row">
                        <div className="entity-main" onClick={() => !isCurrent && onSelectActor(a.id)}>
                          <div className="entity-title">
                            <span>{a.name}</span>
                            <span className="badge badge-gold">Lvl {a.level}</span>
                            {isCurrent && <span className="badge badge-emerald">Open</span>}
                          </div>
                          <div className="entity-sub">
                            <span>{a.subtitle}</span>
                            {a.updatedAt && <span>• Saved {a.updatedAt}</span>}
                          </div>
                        </div>
                        <div className="entity-actions">
                          {!isCurrent && (
                            <button type="button" className="btn btn-sm btn-gold" onClick={() => onSelectActor(a.id)}>
                              Open Sheet
                            </button>
                          )}
                          {actors.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-icon btn-crimson"
                              onClick={() => onDeleteActor(a.id)}
                              title="Delete Actor"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Create New Actor */}
              <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <input
                  className="input"
                  placeholder="Create a new character sheet (e.g., Sylvara, Backup Level 6 Estarian)..."
                  value={newActorName}
                  onChange={(e) => setNewActorName(e.target.value)}
                />
                <button type="submit" className="btn btn-gold">
                  <Plus size={13} /> New Actor
                </button>
              </form>
            </>
          )}

          {tab === 'settings' && (
            <>
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div className="card-title">
                  {desktopStatus ? 'Foundry-Style Local Data Folder' : 'Installable Web App (PWA) & Offline Storage'}
                </div>
                {desktopStatus ? (
                  <>
                    <div style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 700 }}>
                      Connected to Desktop Server — Auto-saving real JSON files + rolling backups to disk!
                    </div>
                    <div style={{ fontSize: 11.5, fontFamily: 'Consolas, monospace', color: 'var(--text-muted)' }}>
                      {desktopStatus.dataDir}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      • <strong>data\actors\</strong> — saved character sheets
                      <br />• <strong>data\backups\</strong> — automatic rolling backups
                      <br />• <strong>data\homebrew\</strong> — drop any 5etools JSON here and it auto-loads into the 5e Importer!
                    </div>
                    <div>
                      <button type="button" className="btn btn-sm btn-gold" onClick={onOpenDataFolder}>
                        <FolderOpen size={13} /> Open Data Folder in Explorer
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 700 }}>
                      Installable Web App (PWA) Storage Active — Works offline &amp; zero antivirus warnings!
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      • Character sheets auto-save immediately in your browser&apos;s storage.
                      <br />• Updated <strong>5etools GitHub data</strong> &amp; uploaded <strong>homebrew JSON</strong> persist offline in IndexedDB.
                      <br />• Persistent storage status:{' '}
                      <strong style={{ color: storagePersisted ? 'var(--emerald)' : 'var(--gold-bright)' }}>
                        {storagePersisted ? 'Granted (Protected from eviction)' : 'Standard browser storage'}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {canInstallPwa && onInstallPwa ? (
                        <button type="button" className="btn btn-sm btn-gold" onClick={onInstallPwa}>
                          <Download size={13} /> Install Desktop App
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-dim)', alignSelf: 'center' }}>
                          Tip: In Opera / Edge / Chrome, click the <strong>Install app</strong> icon in the address bar to pin this as a standalone window.
                        </span>
                      )}
                      {canSaveToFolder && onSaveAllToFolder && (
                        <button type="button" className="btn btn-sm btn-sapphire" onClick={onSaveAllToFolder}>
                          <FolderOpen size={13} /> Save All Sheets to Folder
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div className="card-title">Discord Dice Webhook (Send Rolls to Your D&amp;D Channel)</div>
                <label className="field-label">
                  Discord Webhook URL
                  <input
                    className="input"
                    type="url"
                    placeholder="https://discord.com/api/webhooks/..."
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={autoSend}
                    onChange={(e) => setAutoSend(e.target.checked)}
                  />
                  Automatically post every roll to Discord
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-gold"
                    onClick={() =>
                      onSaveSettings({
                        discordWebhookUrl: webhookUrl.trim(),
                        discordAutoSend: autoSend,
                      })
                    }
                  >
                    Save Webhook Settings
                  </button>
                  {webhookUrl.trim() && (
                    <button type="button" className="btn btn-sm btn-sapphire" onClick={onTestDiscord}>
                      <Send size={12} /> Send Test Roll
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
