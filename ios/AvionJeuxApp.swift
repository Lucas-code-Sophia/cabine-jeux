import SwiftUI
import CoreBluetooth
import WebKit

@main
struct AvionJeuxApp: App {
    var body: some Scene { WindowGroup { ContentView() } }
}

private let serviceID = CBUUID(string: "D4E1A001-6E2C-4AD4-80F0-55E98A2AD511")
private let messageID = CBUUID(string: "D4E1A002-6E2C-4AD4-80F0-55E98A2AD511")

final class BluetoothSession: NSObject, ObservableObject, CBCentralManagerDelegate, CBPeripheralDelegate, CBPeripheralManagerDelegate {
    @Published var status = "Choisissez Créer ou Rejoindre."
    @Published var messages: [String] = []
    @Published var connected = false
    private var central: CBCentralManager?
    private var peripheral: CBPeripheralManager?
    private var remote: CBPeripheral?
    private var characteristic: CBMutableCharacteristic?
    private var remoteCharacteristic: CBCharacteristic?
    private var subscriber: CBCentral?
    var onMessage: ((String) -> Void)?
    var onStatus: ((Bool, String) -> Void)?
    private var role = ""
    // Newline-delimited UTF-8 frames, chunked at the negotiated BLE payload size.
    private var incoming = Data()
    private var outgoing: [Data] = []
    private var writeInFlight = false
    private let maxFrame = 16384

    private func receive(_ chunk: Data) {
        incoming.append(chunk)
        while let end = incoming.firstIndex(of: 10) {
            let frame = incoming.prefix(upTo: end)
            if frame.count <= maxFrame, let text = String(data: frame, encoding: .utf8) { messages.append("Ami : \(text)"); onMessage?(text) }
            else { status = "Message reçu invalide ou trop long." }
            incoming.removeSubrange(...end)
        }
        if incoming.count > maxFrame { incoming.removeAll(); status = "Message reçu trop long." }
    }
    private func flush() {
        guard connected, !outgoing.isEmpty else { return }
        if role == "host", let p = peripheral, let c = characteristic, let subscriber {
            while let first = outgoing.first {
                let size = min(first.count, subscriber.maximumUpdateValueLength)
                guard size > 0 else { return }
                guard p.updateValue(Data(first.prefix(size)), for: c, onSubscribedCentrals: [subscriber]) else { return }
                if size == first.count { outgoing.removeFirst() } else { outgoing[0].removeFirst(size) }
            }
        } else if !writeInFlight, let p = remote, let c = remoteCharacteristic, let first = outgoing.first {
            let size = min(first.count, p.maximumWriteValueLength(for: .withResponse))
            guard size > 0 else { return }
            let chunk = Data(first.prefix(size))
            if size == first.count { outgoing.removeFirst() } else { outgoing[0].removeFirst(size) }
            writeInFlight = true
            p.writeValue(chunk, for: c, type: .withResponse)
        }
    }
    func peripheralManagerIsReady(toUpdateSubscribers peripheral: CBPeripheralManager) { flush() }

    func start(_ role: String) {
        stop()
        self.role = role
        status = "Initialisation du Bluetooth…"
        if role == "host" { peripheral = CBPeripheralManager(delegate: self, queue: nil) }
        else { central = CBCentralManager(delegate: self, queue: nil) }
    }
    func stop() {
        central?.stopScan()
        if let remote { central?.cancelPeripheralConnection(remote) }
        peripheral?.stopAdvertising()
        peripheral?.removeAllServices()
        central = nil; peripheral = nil; remote = nil; characteristic = nil
        remoteCharacteristic = nil; subscriber = nil; connected = false
        incoming.removeAll(); outgoing.removeAll(); writeInFlight = false
        onStatus?(false, "Déconnecté")
    }
    func peripheralManagerDidUpdateState(_ manager: CBPeripheralManager) {
        guard manager === peripheral else { return }
        guard manager.state == .poweredOn else { status = "Bluetooth indisponible : vérifiez son activation et les autorisations."; return }
        let c = CBMutableCharacteristic(type: messageID, properties: [.write, .notify], value: nil, permissions: [.writeable])
        let s = CBMutableService(type: serviceID, primary: true); s.characteristics = [c]
        characteristic = c; manager.add(s)
    }
    func peripheralManager(_ peripheral: CBPeripheralManager, didAdd service: CBService, error: Error?) {
        guard error == nil else { status = "Impossible de créer le service : \(error!.localizedDescription)"; return }
        peripheral.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [serviceID], CBAdvertisementDataLocalNameKey: "Avion Jeux"])
    }
    func peripheralManagerDidStartAdvertising(_ peripheral: CBPeripheralManager, error: Error?) {
        status = error.map { "Annonce impossible : \($0.localizedDescription)" } ?? "Partie créée. En attente de l’autre iPhone…"
    }
    func peripheralManager(_ peripheral: CBPeripheralManager, central: CBCentral, didSubscribeTo characteristic: CBCharacteristic) {
        guard subscriber == nil || subscriber?.identifier == central.identifier else { return }
        subscriber = central; connected = true; status = "Connecté."; onStatus?(true, status)
    }
    func peripheralManager(_ peripheral: CBPeripheralManager, central: CBCentral, didUnsubscribeFrom characteristic: CBCharacteristic) {
        guard central.identifier == subscriber?.identifier else { return }
        subscriber = nil; connected = false; incoming.removeAll(); outgoing.removeAll(); writeInFlight = false; status = "Connexion interrompue. Rejoignez à nouveau."; onStatus?(false, status)
    }
    func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        for request in requests {
            guard request.characteristic.uuid == messageID, request.central.identifier == subscriber?.identifier, let data = request.value else { peripheral.respond(to: request, withResult: .unlikelyError); continue }
            receive(data); peripheral.respond(to: request, withResult: .success)
        }
    }
    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        guard central === self.central else { return }
        guard central.state == .poweredOn else { status = "Bluetooth indisponible : vérifiez son activation et les autorisations."; return }
        status = "Recherche d’une partie…"; central.scanForPeripherals(withServices: [serviceID])
    }
    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String : Any], rssi RSSI: NSNumber) {
        guard remote == nil else { return }; remote = peripheral; central.stopScan(); peripheral.delegate = self
        status = "Connexion en cours…"; central.connect(peripheral)
    }
    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) { peripheral.discoverServices([serviceID]) }
    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) { remote = nil; connected = false; status = "Connexion impossible. Touchez Rejoindre pour réessayer." }
    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) { remote = nil; remoteCharacteristic = nil; connected = false; incoming.removeAll(); outgoing.removeAll(); writeInFlight = false; status = "Connexion interrompue. Rejoignez à nouveau."; onStatus?(false, status) }
    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard error == nil, let service = peripheral.services?.first(where: { $0.uuid == serviceID }) else { status = "Service introuvable."; return }
        peripheral.discoverCharacteristics([messageID], for: service)
    }
    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard error == nil, let c = service.characteristics?.first(where: { $0.uuid == messageID }) else { status = "Canal introuvable."; return }
        remoteCharacteristic = c; peripheral.setNotifyValue(true, for: c)
    }
    func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
        guard error == nil, characteristic.isNotifying else { status = "Abonnement impossible."; return }
        connected = true; status = "Connecté."; onStatus?(true, status)
    }
    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard error == nil, let data = characteristic.value else { return }
        receive(data)
    }
    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        writeInFlight = false
        if let error { outgoing.removeAll(); status = "Envoi échoué : \(error.localizedDescription)" } else { flush() }
    }
    func send(_ text: String) -> Bool {
        let data = Data(text.utf8)
        guard connected, !data.isEmpty, data.count <= maxFrame, !text.contains("\n") else { status = "Message vide, trop long ou contenant un retour à la ligne."; return false }
        guard outgoing.count < 64 else { status = "File d’envoi pleine : réessayez."; return false }
        outgoing.append(data + Data([10])); flush()
        messages.append("Moi : \(text)"); return true
    }
}

struct ContentView: View {
    var body: some View { GameWebView().ignoresSafeArea(edges: .bottom) }
}
