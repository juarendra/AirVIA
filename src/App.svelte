<script lang="ts">
  import ConnectBar from './ui/ConnectBar.svelte';
  import TabBar from './ui/TabBar.svelte';
  import WorkspaceHeader from './ui/layout/WorkspaceHeader.svelte';
  import KeymapGrid from './ui/keymap/KeymapGrid.svelte';
  import KeycodePicker from './ui/keymap/KeycodePicker.svelte';
  import EncoderEditor from './ui/encoder/EncoderEditor.svelte';
  import MacroEditor from './ui/macro/MacroEditor.svelte';
  import LightingPanel from './ui/lighting/LightingPanel.svelte';
  import LayoutOptions from './ui/layout/LayoutOptions.svelte';
  import PacketLog from './ui/console/PacketLog.svelte';
  import DeviceActions from './ui/device/DeviceActions.svelte';
  import Toast from './ui/shared/Toast.svelte';
  import BrowserCheck from './ui/shared/BrowserCheck.svelte';
  import ProfileManager from './ui/profile/ProfileManager.svelte';
  import DefinitionOnboarding from './ui/definition/DefinitionOnboarding.svelte';
  import ManualPage from './ui/manual/ManualPage.svelte';
  import OrthoPadWorkspace from './ui/orthopad/OrthoPadWorkspace.svelte';
  import { toast } from './ui/shared/Toast.svelte';

  import { BLETransport } from './ble/transport';
  import { setTransport } from './ble/dispatch';
  import { OrthoPadSerialTransport } from './serial/transport';
  import { OrthoPadBackend } from './device/orthopad';
  import { setOrthoPadBackend, setOrthoPadConnectionState, setOrthoPadSnapshot, clearOrthoPadState } from './store/orthopad.svelte';
  import { synchronizeDevice, parseDeviceName } from './device/synchronizer';
  import { parseV3Definition } from './core/v3-definition';
  import { parseU32 } from './core/protocol';
  import { onMount } from 'svelte';
  import {
    getActiveTab,
    setActiveTab,
    setDefinition,
    setConnectionState,
    addPacketLog,
    setLayerCount,
    setKeymap,
    setEncoderCount,
    setEncoderMap,
    setDeviceName,
    setSyncPhase,
    setSyncProgress,
    resetDeviceState,
    getDefinition,
    setMacroCount,
    setMacroBytes,
    setMacroBuffer,
    setLayoutOptions,
    setLighting,
    setFirmwareVersion,
    markStale
  } from './store/app.svelte';

  let transport: BLETransport | null = null;
  let orthoPadTransport: OrthoPadSerialTransport | null = null;
  let orthoPadBackend: OrthoPadBackend | null = null;

  async function handleConnect() {
    if (!getDefinition()) {
      toast('Please load a definition file first', 'error');
      return;
    }

    transport = new BLETransport();
    transport.onStateChange = (s) => {
      setConnectionState(s);
      if (s === 'disconnected') {
        setTransport(null);
        // ponytail: mark stale on unexpected disconnects to lock editors, user can reset via ConnectBar later
        markStale();
      }
    };
    transport.onResponse = (pkt) => addPacketLog('rx', pkt);

    try {
      await transport.connect();
    } catch (err) {
      toast('Connection failed', 'error');
      transport = null;
      return;
    }

    setTransport(transport);

    const info = await transport.readInfo();
    if (info) {
      addPacketLog('rx', info);
      // Info frame layout: [0..3] big-endian u32 firmware version,
      // [4..] zero-padded device name.
      if (info.length >= 4) setFirmwareVersion(parseU32(info, 0));
      const name = parseDeviceName(info);
      if (name) setDeviceName(name);
    }

    try {
      const snapshot = await synchronizeDevice();
      setLayerCount(snapshot.layers);
      setKeymap(snapshot.keymap);

      if (snapshot.encoders) {
        setEncoderCount(getDefinition()!.encoders ?? 0);
        setEncoderMap(snapshot.encoders);
      } else {
        setEncoderCount(0);
        setEncoderMap(null);
      }

      if (snapshot.macros) {
        setMacroCount(snapshot.macros.count);
        setMacroBytes(snapshot.macros.bytes);
        setMacroBuffer(snapshot.macros.buffer);
      } else {
        setMacroCount(null);
        setMacroBytes(null);
        setMacroBuffer(null);
      }

      setLayoutOptions(snapshot.layoutOptions ?? null);
      setLighting(snapshot.lighting ?? null);

      toast('Synchronized', 'success');
    } catch (err) {
      console.error('Sync failed:', err);
      toast('Sync failed', 'error');
      setSyncPhase('error');
      setSyncProgress('Sync failed — try reconnecting');
      return;
    }
  }

  async function handleOrthoPadConnect() {
    await handleOrthoPadDisconnect();
    const nextTransport = new OrthoPadSerialTransport();
    const nextBackend = new OrthoPadBackend(nextTransport);
    orthoPadTransport = nextTransport;
    orthoPadBackend = nextBackend;
    nextTransport.onStateChange = (state) => setOrthoPadConnectionState(state);
    setOrthoPadBackend(nextBackend);
    try {
      await nextTransport.connect();
      const snapshot = await nextBackend.sync();
      setOrthoPadSnapshot(snapshot.info, snapshot.config);
    } catch (reason) {
      await handleOrthoPadDisconnect();
      throw reason;
    }
  }

  async function handleOrthoPadDisconnect() {
    await orthoPadTransport?.disconnect();
    orthoPadTransport = null;
    orthoPadBackend = null;
    clearOrthoPadState();
  }

  async function handleDisconnect() {
    await transport?.disconnect();
    setTransport(null);
    transport = null;
    resetDeviceState();
  }

  let fileInput: HTMLInputElement;
  let dragOver = $state(false);

  function triggerFileInput() {
    fileInput.click();
  }

  function handleFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    readDefinitionFile(file);
    input.value = '';
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) readDefinitionFile(file);
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    dragOver = true;
  }

  function handleDragLeave() {
    dragOver = false;
  }

  function readDefinitionFile(file: File) {
    if (file.size > 1024 * 1024) {
      toast('Definition file too large', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const def = parseV3Definition(reader.result as string);
        setDefinition(def);

        if (transport) {
          // Changed def while connected, force disconnect to re-verify matrix
          toast('Definition changed, disconnecting to re-sync', 'error');
          await handleDisconnect();
        }
      } catch (e: unknown) {
        if (e instanceof Error) {
          toast(`Invalid definition: ${e.message}`, 'error');
        } else {
          toast('Invalid definition', 'error');
        }
      }
    };
    reader.readAsText(file);
  }

  async function loadBuiltInDefinition(url: string, label: string) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.text();
      const def = parseV3Definition(json);
      setDefinition(def);
      if (transport) {
        toast('Definition changed, disconnecting to re-sync', 'error');
        await handleDisconnect();
      } else {
        toast(`Loaded ${label}`, 'success');
      }
    } catch (e: unknown) {
      toast(`Failed to load ${label}: ${e instanceof Error ? e.message : 'error'}`, 'error');
    }
  }

  const activeTab = $derived(getActiveTab());

  onMount(() => {
    function onNavigate(e: Event) {
      const tab = (e as CustomEvent<string>).detail;
      if (tab === 'manual') setActiveTab('manual');
    }
    window.addEventListener('airvia-navigate', onNavigate);
    return () => window.removeEventListener('airvia-navigate', onNavigate);
  });
</script>

<BrowserCheck>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="h-[100dvh] flex flex-col md:flex-row bg-bg-dark text-text-primary"
    ondrop={handleDrop}
    ondragover={handleDragOver}
    ondragleave={handleDragLeave}
  >
    <!-- Desktop sidebar rail -->
    <aside class="hidden md:flex md:w-60 md:min-w-[240px] bg-surface-dark border-r border-surface-raised flex-col">
      <ConnectBar onConnect={handleConnect} onDisconnect={handleDisconnect} />
      <div class="flex-1 overflow-y-auto">
        <TabBar />
      </div>
    </aside>

    <!-- Mobile connect header -->
    <div class="md:hidden">
      <ConnectBar onConnect={handleConnect} onDisconnect={handleDisconnect} />
    </div>

    <!-- Main Editor Area -->
    <main class="flex-1 flex flex-col min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      {#if activeTab === 'orthopad'}
        <div class="bg-surface-dark border-b border-surface-raised px-4 py-3 md:px-5 md:py-4">
          <h1 class="text-base md:text-lg font-bold text-text-primary">OrthoPad CAD Configurator</h1>
        </div>
      {:else if activeTab !== 'manual' && getDefinition()}
        <WorkspaceHeader />
      {:else}
        <div class="bg-surface-dark border-b border-surface-raised px-4 py-3 md:px-5 md:py-4">
          <h1 class="text-base md:text-lg font-bold text-text-primary">Manual Pengguna</h1>
        </div>
      {/if}

      <div class="flex-1 min-h-0">
        {#if activeTab === 'orthopad'}
          <OrthoPadWorkspace onConnect={handleOrthoPadConnect} onDisconnect={handleOrthoPadDisconnect} />
        {:else if !getDefinition() && activeTab !== 'manual'}
          <DefinitionOnboarding onLoad={triggerFileInput} onLoadPreset={loadBuiltInDefinition} />
        {:else if activeTab === 'keymap'}
          <KeymapGrid />
        {:else if activeTab === 'encoder'}
          <EncoderEditor />
        {:else if activeTab === 'macros'}
          <MacroEditor />
        {:else if activeTab === 'lighting'}
          <LightingPanel />
        {:else if activeTab === 'profiles'}
          <ProfileManager />
        {:else if activeTab === 'layout'}
          <LayoutOptions />
        {:else if activeTab === 'actions'}
          <DeviceActions onReplaceDefinition={triggerFileInput} />
        {:else if activeTab === 'console'}
          <PacketLog />
        {:else if activeTab === 'manual'}
          <ManualPage />
        {/if}
      </div>
    </main>

    {#if dragOver}
      <div class="fixed inset-0 bg-black/60 border-2 border-dashed border-accent-cyan z-40 pointer-events-none flex items-center justify-center">
        <span class="text-2xl text-accent-cyan font-bold">Drop V3 definition JSON</span>
      </div>
    {/if}

    <input
      type="file"
      accept=".json,application/json"
      bind:this={fileInput}
      onchange={handleFileChange}
      class="hidden"
    />

    <Toast />
    <KeycodePicker />
  </div>
</BrowserCheck>
