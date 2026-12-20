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
  import MatrixTester from './ui/tester/MatrixTester.svelte';
  import PacketLog from './ui/console/PacketLog.svelte';
  import DeviceActions from './ui/device/DeviceActions.svelte';
  import Toast from './ui/shared/Toast.svelte';
  import BrowserCheck from './ui/shared/BrowserCheck.svelte';
  import ProfileManager from './ui/profile/ProfileManager.svelte';
  import DefinitionOnboarding from './ui/definition/DefinitionOnboarding.svelte';
  import ManualPage from './ui/manual/ManualPage.svelte';
  import OrthoPadWorkspace from './ui/orthopad/OrthoPadWorkspace.svelte';
  import ZmkWorkspace from './ui/zmk/ZmkWorkspace.svelte';
  import TapDanceEditor from './ui/vial/TapDanceEditor.svelte';
  import ComboEditor from './ui/vial/ComboEditor.svelte';
  import KeyOverrideEditor from './ui/vial/KeyOverrideEditor.svelte';
  import AltRepeatKeyEditor from './ui/vial/AltRepeatKeyEditor.svelte';
  import QmkSettingsPanel from './ui/vial/QmkSettingsPanel.svelte';
  import VialUnlockModal from './ui/vial/VialUnlockModal.svelte';
  import { toast } from './ui/shared/Toast.svelte';

  import { BLETransport, type Transport } from './ble/transport';
  import { WebHIDTransport } from './hid/transport';
  import { VialSimulatorTransport } from './ble/simulator';
  import { setTransport } from './ble/dispatch';
  import { OrthoPadSerialTransport } from './serial/transport';
  import { OrthoPadBackend } from './device/orthopad';
  import { setOrthoPadBackend, setOrthoPadConnectionState, setOrthoPadSnapshot, clearOrthoPadState } from './store/orthopad.svelte';
  import { synchronizeDevice, parseDeviceName } from './device/synchronizer';
  import { probeVialDevice, fetchVialDefinition, syncVialState } from './device/vial';
  import { applyVialSnapshot, resetVialState } from './store/vial.svelte';
  import { connectZmkSimulator, disconnectZmk } from './store/zmk.svelte';
  import { parseV3Definition } from './core/v3-definition';
  import { parseU32 } from './core/protocol';
  import { onMount } from 'svelte';
  import {
    getActiveTab,
    setActiveTab,
    setDefinition,
    setConnectionState,
    setSessionMode,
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
    markStale,
  } from './store/app.svelte';

  let transport: Transport | null = null;
  let orthoPadTransport: OrthoPadSerialTransport | null = null;
  let orthoPadBackend: OrthoPadBackend | null = null;

  function commitViaSnapshot(snapshot: Awaited<ReturnType<typeof synchronizeDevice>>) {
    setLayerCount(snapshot.layers);
    setKeymap(snapshot.keymap);

    if (snapshot.encoders) {
      setEncoderCount(getDefinition()?.encoders ?? 0);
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
  }

  async function handleConnect() {
    if (!getDefinition()) {
      toast('Please load a definition file first', 'error');
      return;
    }

    await handleDisconnect();
    const ble = new BLETransport();
    transport = ble;
    ble.onStateChange = (s) => {
      setConnectionState(s);
      if (s === 'disconnected') {
        setTransport(null);
        markStale();
      }
    };
    ble.onResponse = (pkt) => addPacketLog('rx', pkt);

    try {
      await ble.connect();
    } catch {
      toast('Connection failed', 'error');
      transport = null;
      return;
    }

    setTransport(ble);
    setSessionMode('via-ble');

    const info = await ble.readInfo();
    if (info) {
      addPacketLog('rx', info);
      if (info.length >= 4) setFirmwareVersion(parseU32(info, 0));
      const name = parseDeviceName(info);
      if (name) setDeviceName(name);
    }

    try {
      const snapshot = await synchronizeDevice();
      commitViaSnapshot(snapshot);
      toast('Synchronized', 'success');
    } catch (err) {
      console.error('Sync failed:', err);
      toast('Sync failed', 'error');
      setSyncPhase('error');
      setSyncProgress('Sync failed — try reconnecting');
    }
  }

  async function syncUsbOrVialTransport(activeTransport: Transport, modeKind: 'hid' | 'sim') {
    transport = activeTransport;
    activeTransport.onStateChange = (s) => {
      setConnectionState(s);
      if (s === 'disconnected') {
        setTransport(null);
        markStale();
      }
    };
    activeTransport.onResponse = (pkt) => addPacketLog('rx', pkt);

    await activeTransport.connect();
    setConnectionState('connected');
    setTransport(activeTransport);

    const info = await activeTransport.readInfo();
    if (info) {
      const name = parseDeviceName(info);
      if (name) setDeviceName(name);
    }

    // Auto-detect Vial firmware (`0xFE 0x00`) -> self-describing XZ definition!
    setSyncPhase('syncing');
    setSyncProgress('Probing VIA / Vial protocol');
    const vialId = await probeVialDevice();

    if (vialId) {
      setSessionMode(modeKind === 'sim' ? 'vial-sim' : 'vial');
      setSyncProgress('Downloading self-describing Vial definition');
      const def = await fetchVialDefinition();
      setDefinition(def);
      setDeviceName(def.name);

      const viaSnap = await synchronizeDevice({ minProtocolVersion: 0x0009, isVial: true });
      commitViaSnapshot(viaSnap);

      const vialSnap = await syncVialState(vialId, def, (msg) => setSyncProgress(msg));
      applyVialSnapshot(vialSnap);
      setSyncPhase('ready');
      setSyncProgress('');
      toast(`Connected to Vial v${vialId.protocolVersion}: ${def.name}`, 'success');
      return;
    }

    // Standard USB VIA (v9..v13)
    if (!getDefinition()) {
      setSyncPhase('error');
      setSyncProgress('VIA USB keyboard detected — load its V2/V3 JSON definition to sync');
      toast('VIA USB keyboard connected. Load a VIA V2/V3 JSON definition to continue.', 'error');
      return;
    }

    setSessionMode(modeKind === 'sim' ? 'via-sim' : 'via-hid');
    const viaSnap = await synchronizeDevice({ minProtocolVersion: 0x0009, isVial: false });
    commitViaSnapshot(viaSnap);
    toast('USB VIA synchronized', 'success');
  }

  async function handleConnectUsb() {
    await handleDisconnect();
    const hid = new WebHIDTransport();
    try {
      await syncUsbOrVialTransport(hid, 'hid');
    } catch (err) {
      console.error('USB connect failed:', err);
      toast(err instanceof Error ? err.message : 'USB HID connection failed', 'error');
      setSyncPhase('error');
      setSyncProgress('USB sync failed');
      throw err;
    }
  }

  async function handleLaunchDemoVial() {
    await disconnectZmk();
    await handleDisconnect();
    const sim = new VialSimulatorTransport();
    try {
      await syncUsbOrVialTransport(sim, 'sim');
      setActiveTab('keymap');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Demo Vial launch failed', 'error');
    }
  }

  async function handleLaunchDemoZmk() {
    await handleDisconnect();
    setActiveTab('zmk');
    await connectZmkSimulator(false);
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
    resetVialState();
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
    if (file.size > 2 * 1024 * 1024) {
      toast('Definition file too large', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const def = parseV3Definition(reader.result as string);
        setDefinition(def);

        if (transport) {
          toast('Definition changed, disconnecting to re-sync', 'error');
          await handleDisconnect();
        } else {
          toast(`Loaded ${def.name} (${def.format ?? 'v3'})`, 'success');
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
  const standaloneTabs = new Set(['orthopad', 'zmk', 'manual', 'tester']);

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
    class="h-[100dvh] flex flex-col md:flex-row bg-[#eceef1] text-[#14171c]"
    ondrop={handleDrop}
    ondragover={handleDragOver}
    ondragleave={handleDragLeave}
  >
    <!-- Desktop sidebar rail -->
    <aside class="hidden md:flex md:w-56 md:min-w-[224px] bg-[#f6f7f9] border-r border-[#d2d8e0] flex-col">
      <ConnectBar
        onConnect={handleConnect}
        onConnectUsb={handleConnectUsb}
        onLaunchDemoVial={handleLaunchDemoVial}
        onLaunchDemoZmk={handleLaunchDemoZmk}
        onDisconnect={handleDisconnect}
      />
      <div class="flex-1 min-h-0 overflow-y-auto">
        <TabBar />
      </div>
    </aside>

    <!-- Mobile connect header -->
    <div class="md:hidden">
      <ConnectBar
        onConnect={handleConnect}
        onConnectUsb={handleConnectUsb}
        onLaunchDemoVial={handleLaunchDemoVial}
        onLaunchDemoZmk={handleLaunchDemoZmk}
        onDisconnect={handleDisconnect}
      />
    </div>

    <!-- Main Editor Area -->
    <main class="flex-1 flex flex-col min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      {#if activeTab === 'orthopad'}
        <div class="bg-white border-b border-[#d2d8e0] px-4 py-3 md:px-6 md:py-3.5">
          <h1 class="text-base font-semibold tracking-tight text-[#14171c]">OrthoPad CAD Configurator</h1>
        </div>
      {:else if activeTab === 'zmk'}
        <div class="bg-white border-b border-[#d2d8e0] px-4 py-3 md:px-6 md:py-3.5">
          <h1 class="text-base font-semibold tracking-tight text-[#14171c]">ZMK Studio</h1>
        </div>
      {:else if activeTab !== 'manual' && (getDefinition() || activeTab === 'tester')}
        <WorkspaceHeader />
      {:else}
        <div class="bg-white border-b border-[#d2d8e0] px-4 py-3 md:px-6 md:py-3.5">
          <h1 class="text-base font-semibold tracking-tight text-[#14171c]">
            {activeTab === 'manual' ? 'Manual Pengguna' : 'AirVIA'}
          </h1>
        </div>
      {/if}

      <div class="flex-1 min-h-0 workbench-mat overflow-hidden">
        {#if activeTab === 'orthopad'}
          <OrthoPadWorkspace onConnect={handleOrthoPadConnect} onDisconnect={handleOrthoPadDisconnect} />
        {:else if activeTab === 'zmk'}
          <ZmkWorkspace onBeforeConnect={handleDisconnect} />
        {:else if activeTab === 'tester'}
          <MatrixTester />
        {:else if activeTab === 'manual'}
          <ManualPage />
        {:else if !getDefinition() && !standaloneTabs.has(activeTab)}
          <DefinitionOnboarding
            onLoad={triggerFileInput}
            onLoadPreset={loadBuiltInDefinition}
            onConnectUsb={handleConnectUsb}
            onLaunchDemoVial={handleLaunchDemoVial}
            onOpenZmk={() => setActiveTab('zmk')}
          />
        {:else if activeTab === 'keymap'}
          <KeymapGrid />
        {:else if activeTab === 'encoder'}
          <EncoderEditor />
        {:else if activeTab === 'macros'}
          <MacroEditor />
        {:else if activeTab === 'lighting'}
          <LightingPanel />
        {:else if activeTab === 'tapdance'}
          <TapDanceEditor />
        {:else if activeTab === 'combos'}
          <ComboEditor />
        {:else if activeTab === 'overrides'}
          <KeyOverrideEditor />
        {:else if activeTab === 'altrepeat'}
          <AltRepeatKeyEditor />
        {:else if activeTab === 'qmksettings'}
          <QmkSettingsPanel />
        {:else if activeTab === 'profiles'}
          <ProfileManager />
        {:else if activeTab === 'layout'}
          <LayoutOptions />
        {:else if activeTab === 'actions'}
          <DeviceActions onReplaceDefinition={triggerFileInput} />
        {:else if activeTab === 'console'}
          <PacketLog />
        {/if}
      </div>
    </main>

    {#if dragOver}
      <div class="fixed inset-0 bg-[#14171c]/55 border-2 border-dashed border-[#e84b1a] z-40 pointer-events-none flex items-center justify-center">
        <span class="px-5 py-3 rounded-lg bg-white text-base text-[#14171c] font-semibold shadow-xl">Drop VIA V2/V3 or Vial JSON definition</span>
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
    <VialUnlockModal />
  </div>
</BrowserCheck>
