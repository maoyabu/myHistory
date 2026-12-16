import SwiftUI
import SwiftData
import Foundation

@main
struct My_History_for_MacApp: App {
    private let modelContainer: ModelContainer

    init() {
        CloudSyncMonitor.shared.start()
        modelContainer = Self.makeModelContainer()
    }

    private static func makeModelContainer() -> ModelContainer {
        let storeURL = macStoreURL()
        let configuration = ModelConfiguration(
            "MyHistoryMac",
            url: storeURL,
            cloudKitDatabase: .private("iCloud.com.MasayukiOyabu.My-History")
        )

        do {
            return try ModelContainer(
                for: CategoryModel.self,
                FieldDefinitionModel.self,
                HistoryEntryModel.self,
                AppMeta.self,
                BackupSnapshot.self,
                SearchHistoryModel.self,
                configurations: configuration
            )
        } catch {
            recoverBrokenStoreIfNeeded(storeURL: storeURL)
            do {
                return try ModelContainer(
                    for: CategoryModel.self,
                    FieldDefinitionModel.self,
                    HistoryEntryModel.self,
                    AppMeta.self,
                    BackupSnapshot.self,
                    SearchHistoryModel.self,
                    configurations: configuration
                )
            } catch {
                fatalError(error.localizedDescription)
            }
        }
    }

    private static func macStoreURL() -> URL {
        let base = try? FileManager.default.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )
        let directory = (base ?? URL(fileURLWithPath: NSTemporaryDirectory()))
            .appendingPathComponent("MyHistoryMacStore", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory.appendingPathComponent("MyHistoryMac.store")
    }

    private static func recoverBrokenStoreIfNeeded(storeURL: URL) {
        let recoveryDirectory = storeURL.deletingLastPathComponent()
            .appendingPathComponent("Recovered-\(Int(Date().timeIntervalSince1970))", isDirectory: true)
        try? FileManager.default.createDirectory(at: recoveryDirectory, withIntermediateDirectories: true)

        let candidateURLs = [
            storeURL,
            URL(fileURLWithPath: storeURL.path + "-wal"),
            URL(fileURLWithPath: storeURL.path + "-shm")
        ]

        for fileURL in candidateURLs {
            guard FileManager.default.fileExists(atPath: fileURL.path) else { continue }
            let destinationURL = recoveryDirectory.appendingPathComponent(fileURL.lastPathComponent)
            try? FileManager.default.moveItem(at: fileURL, to: destinationURL)
        }

        print("MyHistoryStoreRecovery: moved broken macOS store to \(recoveryDirectory.path)")
    }

    var body: some Scene {
        WindowGroup {
            MacContentView()
                .frame(minWidth: 900, minHeight: 700)
        }
        .modelContainer(modelContainer)

        // Separate settings window (opened from the sidebar or ⌘,).
        Settings {
            AppSettingsView()
                .appLockGate()
        }
        .modelContainer(modelContainer)
    }
}
