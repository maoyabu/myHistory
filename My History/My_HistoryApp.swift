//
//  My_HistoryApp.swift
//  My History
//
//  Created by Masayuki Oyabu on 2026/03/17.
//

import SwiftUI
import SwiftData
import Foundation

@main
struct My_HistoryApp: App {
    private let modelContainer: ModelContainer

    init() {
        modelContainer = Self.makeModelContainer()
    }

    private static func makeModelContainer() -> ModelContainer {
        let configuration = makeConfiguration()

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
#if os(iOS)
            recoverBrokenStoreIfNeeded(storeURL: iPhoneStoreURL())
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
#else
            fatalError(error.localizedDescription)
#endif
        }
    }

    private static func makeConfiguration() -> ModelConfiguration {
#if os(iOS)
        let storeURL = iPhoneStoreURL()
        recoverOversizedStoreIfNeeded(storeURL: storeURL)
        return ModelConfiguration(
            "MyHistoryiPhone",
            url: storeURL,
            cloudKitDatabase: .private("iCloud.com.MasayukiOyabu.My-History")
        )
#else
        return ModelConfiguration(cloudKitDatabase: .private("iCloud.com.MasayukiOyabu.My-History"))
#endif
    }

#if os(iOS)
    private static func iPhoneStoreURL() -> URL {
        let base = try? FileManager.default.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )
        let directory = (base ?? URL(fileURLWithPath: NSTemporaryDirectory()))
            .appendingPathComponent("MyHistoryStore", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory.appendingPathComponent("MyHistory.store")
    }

    private static func recoverOversizedStoreIfNeeded(storeURL: URL) {
        let walURL = URL(fileURLWithPath: storeURL.path + "-wal")
        let maxWALBytes = 64 * 1024 * 1024

        guard let attributes = try? FileManager.default.attributesOfItem(atPath: walURL.path),
              let walBytes = attributes[.size] as? NSNumber,
              walBytes.intValue > maxWALBytes else {
            return
        }

        let recoveryDirectory = storeURL.deletingLastPathComponent()
            .appendingPathComponent("Recovered-\(Int(Date().timeIntervalSince1970))", isDirectory: true)
        try? FileManager.default.createDirectory(at: recoveryDirectory, withIntermediateDirectories: true)

        let candidateURLs = [
            storeURL,
            walURL,
            URL(fileURLWithPath: storeURL.path + "-shm")
        ]

        for fileURL in candidateURLs {
            guard FileManager.default.fileExists(atPath: fileURL.path) else { continue }
            let destinationURL = recoveryDirectory.appendingPathComponent(fileURL.lastPathComponent)
            try? FileManager.default.moveItem(at: fileURL, to: destinationURL)
        }

        print("MyHistoryStoreRecovery: moved oversized iPhone store to \(recoveryDirectory.path)")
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

        print("MyHistoryStoreRecovery: moved broken iPhone store to \(recoveryDirectory.path)")
    }
#endif

    var body: some Scene {
        WindowGroup {
            ContentView()
#if os(macOS)
                .frame(minWidth: 900, minHeight: 700)
#endif
        }
        .modelContainer(modelContainer)
    }
}
