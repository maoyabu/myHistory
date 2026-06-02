import SwiftUI
import SwiftData
import Foundation
#if os(iOS)
import UIKit
#endif
#if os(macOS)
import AppKit
#endif

@Model
final class CategoryModel {
    var id: UUID = UUID()
    var name: String = ""
    var colorHex: String = "#808080"
    var isDefault: Bool = false
    var defaultKey: String? = nil
    var displayFieldIDsData: Data = Data()
    var orderIndex: Int = 0

    @Relationship(deleteRule: .cascade, inverse: \FieldDefinitionModel.category)
    var fields: [FieldDefinitionModel]? = []

    @Relationship(deleteRule: .nullify, inverse: \HistoryEntryModel.category)
    var entries: [HistoryEntryModel]? = []

    init(
        name: String,
        colorHex: String,
        isDefault: Bool,
        defaultKey: String? = nil,
        orderIndex: Int = 0,
        fields: [FieldDefinitionModel] = [],
        displayFieldIDsData: Data = Data()
    ) {
        self.id = UUID()
        self.name = name
        self.colorHex = colorHex
        self.isDefault = isDefault
        self.defaultKey = defaultKey
        self.orderIndex = orderIndex
        self.fields = fields
        self.entries = []
        self.displayFieldIDsData = displayFieldIDsData
    }

    var color: Color {
        Color(hex: colorHex) ?? .gray
    }

    func setColor(_ color: Color) {
        colorHex = color.toHex() ?? "#808080"
    }

    func orderedFields() -> [FieldDefinitionModel] {
        (fields ?? []).sorted { $0.orderIndex < $1.orderIndex }
    }

    func displayFieldIDs() -> [UUID] {
        guard !displayFieldIDsData.isEmpty else { return [] }
        do {
            let ids = try JSONDecoder().decode([String].self, from: displayFieldIDsData)
            return ids.compactMap { UUID(uuidString: $0) }
        } catch {
            return []
        }
    }

    func setDisplayFieldIDs(_ ids: [UUID]) {
        let strings = ids.map { $0.uuidString }
        do {
            displayFieldIDsData = try JSONEncoder().encode(strings)
        } catch {
            displayFieldIDsData = Data()
        }
}

}

@Model
final class AppMeta {
    static let sharedID = UUID(uuidString: "8C7A3C78-0C7C-4C1C-B5F6-6A1B07C2E7A4")!
    var id: UUID = AppMeta.sharedID
    var didSeedDefaults: Bool = false
    var lastSeedAt: Date? = nil
    var ownerName: String = ""
    var lastNameKana: String = ""
    var firstNameKana: String = ""
    var lastName: String = ""
    var firstName: String = ""
    var postalCode: String = ""
    var prefecture: String = ""
    var city: String = ""
    var streetAddress: String = ""
    var homePhone: String = ""
    var mobilePhone: String = ""
    var email: String = ""
    var genderRaw: String = Gender.unspecified.rawValue
    var workSummary: String = ""
    var qualifications: String = ""
    var experienceKnowledge: String = ""
    var selfPR: String = ""
    @Attribute(.externalStorage)
    var profilePhotoData: Data = Data()
    var birthDate: Date? = nil
    var bloodTypeRaw: String = BloodType.unknown.rawValue
    var customFieldTypeOptionsData: Data = Data()
    var initialEntryLimit: Int = 20

    init(didSeedDefaults: Bool = false) {
        self.id = AppMeta.sharedID
        self.didSeedDefaults = didSeedDefaults
        self.lastSeedAt = nil
    }

    var bloodType: BloodType {
        get { BloodType(rawValue: bloodTypeRaw) ?? .unknown }
        set { bloodTypeRaw = newValue.rawValue }
    }

    var gender: Gender {
        get { Gender(rawValue: genderRaw) ?? .unspecified }
        set { genderRaw = newValue.rawValue }
    }

    func customFieldTypeOptions() -> [String] {
        guard !customFieldTypeOptionsData.isEmpty else { return [] }
        do {
            return try JSONDecoder().decode([String].self, from: customFieldTypeOptionsData)
        } catch {
            return []
        }
    }

    func setCustomFieldTypeOptions(_ options: [String]) {
        let sanitized = options.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        do {
            customFieldTypeOptionsData = try JSONEncoder().encode(sanitized)
        } catch {
            customFieldTypeOptionsData = Data()
        }
    }

    func addCustomFieldTypeOption(_ option: String) {
        let trimmed = option.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        var current = customFieldTypeOptions()
        if !current.contains(trimmed) {
            current.append(trimmed)
            setCustomFieldTypeOptions(current)
        }
    }
}

@Model
final class BackupSnapshot {
    var id: UUID = UUID()
    var createdAt: Date = Date()
    @Attribute(.externalStorage)
    var payloadData: Data = Data()
    var deviceID: String = ""
    var deviceName: String = ""
    var devicePlatform: String = ""

    init(createdAt: Date, payloadData: Data, deviceID: String, deviceName: String, devicePlatform: String) {
        self.id = UUID()
        self.createdAt = createdAt
        self.payloadData = payloadData
        self.deviceID = deviceID
        self.deviceName = deviceName
        self.devicePlatform = devicePlatform
    }
}

@Model
final class SearchHistoryModel {
    var id: UUID = UUID()
    var term: String = ""
    var normalizedTerm: String = ""
    var searchedAt: Date = Date()

    init(term: String, searchedAt: Date = Date()) {
        self.id = UUID()
        self.term = term.trimmingCharacters(in: .whitespacesAndNewlines)
        self.normalizedTerm = normalizedSearchTerm(term)
        self.searchedAt = searchedAt
    }
}

func normalizedSearchTerm(_ term: String) -> String {
    term
        .trimmingCharacters(in: .whitespacesAndNewlines)
        .lowercased()
}

enum BloodType: String, CaseIterable, Identifiable, Codable {
    case a
    case b
    case o
    case ab
    case unknown

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .a: return "A"
        case .b: return "B"
        case .o: return "O"
        case .ab: return "AB"
        case .unknown: return "不明"
        }
    }
}

enum Gender: String, CaseIterable, Identifiable, Codable {
    case unspecified
    case male
    case female
    case other

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .unspecified:
            return "未設定"
        case .male:
            return "男性"
        case .female:
            return "女性"
        case .other:
            return "その他"
        }
    }
}

@Model
final class FieldDefinitionModel {
    var id: UUID = UUID()
    var name: String = ""
    var typeRaw: String = FieldType.text.rawValue
    var standardKeyRaw: String?
    var customTypeName: String? = nil
    var isStandard: Bool = false
    var isRequired: Bool = false
    var orderIndex: Int = 0

    var category: CategoryModel?

    init(name: String, type: FieldType, customTypeName: String? = nil, standardKey: StandardFieldKey? = nil, isStandard: Bool = false, isRequired: Bool = false, orderIndex: Int) {
        self.id = UUID()
        self.name = name
        self.typeRaw = type.rawValue
        self.standardKeyRaw = standardKey?.rawValue
        self.customTypeName = customTypeName
        self.isStandard = isStandard
        self.isRequired = isRequired
        self.orderIndex = orderIndex
    }

    var type: FieldType {
        FieldType(rawValue: typeRaw) ?? .text
    }

    var standardKey: StandardFieldKey? {
        guard let raw = standardKeyRaw else { return nil }
        return StandardFieldKey(rawValue: raw)
    }
}

@Model
final class HistoryEntryModel {
    var id: UUID = UUID()
    var category: CategoryModel?
    var categoryNameSnapshot: String = ""
    var categoryDefaultKeySnapshot: String? = nil
    var dateUnknown: Bool = false
    var isOngoing: Bool = false
    var startDate: Date = Date()
    var endDate: Date = Date()
    var url: String = ""
    var comment: String = ""
    var tags: String = ""
    var photos: String = ""
    var isActive: Bool = true
    var customValuesData: Data = Data()
    var customValuesByNameData: Data = Data()
    var photosData: Data = Data()

    init(category: CategoryModel? = nil) {
        self.id = UUID()
        self.category = category
        self.dateUnknown = false
        self.isOngoing = false
        self.startDate = Date()
        self.endDate = Date()
        self.url = ""
        self.comment = ""
        self.tags = ""
        self.photos = ""
        self.isActive = true
        self.customValuesData = Data()
        self.photosData = Data()
    }

    func value(for fieldID: UUID) -> FieldValueCodable? {
        decodeCustomValues()[fieldID.uuidString]
    }

    func value(for field: FieldDefinitionModel) -> FieldValueCodable? {
        if let value = value(for: field.id) {
            return value
        }
        let byName = decodeCustomValuesByName()
        return byName[field.name]
    }

    func setValue(_ value: FieldValueCodable?, for fieldID: UUID) {
        var values = decodeCustomValues()
        if let value {
            values[fieldID.uuidString] = value
        } else {
            values.removeValue(forKey: fieldID.uuidString)
        }
        encodeCustomValues(values)
    }

    func setValue(_ value: FieldValueCodable?, for field: FieldDefinitionModel, category: CategoryModel?) {
        setValue(value, for: field.id)
        var byName = decodeCustomValuesByName()
        if let value {
            byName[field.name] = value
        } else {
            byName.removeValue(forKey: field.name)
        }
        encodeCustomValuesByName(byName)
        updateCategorySnapshot(category: category)
    }

    func updateCategorySnapshot(category: CategoryModel?) {
        guard let category else { return }
        categoryNameSnapshot = category.name
        categoryDefaultKeySnapshot = category.defaultKey
    }

    func ensureValuesByNameBackfill(for category: CategoryModel) {
        guard customValuesByNameData.isEmpty else {
            updateCategorySnapshot(category: category)
            return
        }
        var byName: [String: FieldValueCodable] = [:]
        for field in category.orderedFields() {
            if let value = value(for: field.id) {
                byName[field.name] = value
            }
        }
        if !byName.isEmpty {
            encodeCustomValuesByName(byName)
        }
        updateCategorySnapshot(category: category)
    }

    private func decodeCustomValues() -> [String: FieldValueCodable] {
        guard !customValuesData.isEmpty else { return [:] }
        do {
            return try JSONDecoder().decode([String: FieldValueCodable].self, from: customValuesData)
        } catch {
            return [:]
        }
    }

    func customValueFieldIDStrings() -> Set<String> {
        Set(decodeCustomValues().keys)
    }

    private func encodeCustomValues(_ values: [String: FieldValueCodable]) {
        do {
            customValuesData = try JSONEncoder().encode(values)
        } catch {
            customValuesData = Data()
        }
    }

    private func decodeCustomValuesByName() -> [String: FieldValueCodable] {
        guard !customValuesByNameData.isEmpty else { return [:] }
        do {
            return try JSONDecoder().decode([String: FieldValueCodable].self, from: customValuesByNameData)
        } catch {
            return [:]
        }
    }

    func valuesByNameSnapshot() -> [String: FieldValueCodable] {
        decodeCustomValuesByName()
    }

    private func encodeCustomValuesByName(_ values: [String: FieldValueCodable]) {
        do {
            customValuesByNameData = try JSONEncoder().encode(values)
        } catch {
            customValuesByNameData = Data()
        }
    }

    func valuesByName(from category: CategoryModel) -> [String: FieldValueCodable] {
        var values: [String: FieldValueCodable] = [:]
        for field in category.orderedFields() {
            if let value = value(for: field.id) {
                values[field.name] = value
            }
        }
        return values
    }

    func applyValuesByName(_ values: [String: FieldValueCodable], category: CategoryModel) {
        encodeCustomValuesByName(values)
        var idValues = decodeCustomValues()
        for field in category.orderedFields() {
            if let value = values[field.name] {
                idValues[field.id.uuidString] = value
            }
        }
        encodeCustomValues(idValues)
        updateCategorySnapshot(category: category)
    }

    func setPhotos(_ dataList: [Data]) {
        do {
            photosData = try JSONEncoder().encode(dataList)
        } catch {
            photosData = Data()
        }
    }

    func photoDataList() -> [Data] {
        guard !photosData.isEmpty else { return [] }
        do {
            return try JSONDecoder().decode([Data].self, from: photosData)
        } catch {
            return []
        }
    }

    func primaryText(category: CategoryModel?) -> String {
        guard let category else { return "History" }
        if let field = category.orderedFields().first(where: { !$0.isStandard }),
           let value = value(for: field)?.stringValue,
           !value.isEmpty {
            return value
        }
        return "History"
    }

    func dateRangeText() -> String {
        if dateUnknown {
            return "年月日不明"
        }
        let formatter = DateFormatter()
        formatter.dateStyle = .medium
        if isOngoing {
            return "\(formatter.string(from: startDate)) 〜 継続中"
        }
        return "\(formatter.string(from: startDate)) 〜 \(formatter.string(from: endDate))"
    }
}

enum FieldValueCodable: Codable, Hashable {
    case text(String)
    case textArea(String)
    case date(Date)
    case number(Double)
    case url(String)
    case toggle(Bool)

    var stringValue: String? {
        switch self {
        case .text(let value), .textArea(let value), .url(let value):
            return value
        default:
            return nil
        }
    }

    var numberValue: Double? {
        switch self {
        case .number(let value):
            return value
        default:
            return nil
        }
    }

    var dateValue: Date? {
        switch self {
        case .date(let value):
            return value
        default:
            return nil
        }
    }

    var toggleValue: Bool? {
        switch self {
        case .toggle(let value):
            return value
        default:
            return nil
        }
}

}

enum StandardFieldKey: String, CaseIterable, Codable {
    case startDate
    case endDate
    case url
    case comment
    case tags
    case photos
    case active

    var displayName: String {
        switch self {
        case .startDate:
            return "開始日"
        case .endDate:
            return "終了日"
        case .url:
            return "URL"
        case .comment:
            return "コメント"
        case .tags:
            return "タグ"
        case .photos:
            return "写真（複数）"
        case .active:
            return "activeフラグ"
        }
    }

    var type: FieldType {
        switch self {
        case .startDate, .endDate:
            return .date
        case .url:
            return .url
        case .comment:
            return .textArea
        case .tags, .photos:
            return .text
        case .active:
            return .toggle
        }
    }
}

enum FieldType: String, CaseIterable, Identifiable, Codable {
    case text
    case textArea
    case date
    case number
    case url
    case toggle
    case comboBox

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .text:
            return "テキスト"
        case .textArea:
            return "テキストエリア"
        case .date:
            return "日付"
        case .number:
            return "数値"
        case .url:
            return "URL"
        case .toggle:
            return "フラグ"
        case .comboBox:
            return "コンボボックス"
        }
    }

    static var customCases: [FieldType] {
        [.text, .textArea, .date, .number, .url, .comboBox]
    }
}

// Color hex helpers
extension Color {
    init?(hex: String) {
        let hex = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        guard hex.count == 6, let int = Int(hex, radix: 16) else { return nil }
        let red = Double((int >> 16) & 0xFF) / 255.0
        let green = Double((int >> 8) & 0xFF) / 255.0
        let blue = Double(int & 0xFF) / 255.0
        self = Color(red: red, green: green, blue: blue)
    }

    func toHex() -> String? {
        #if os(iOS)
        let components = UIColor(self).cgColor.components
        #elseif os(macOS)
        let components = NSColor(self).cgColor.components
        #else
        let components: [CGFloat]? = nil
        #endif
        guard let components, components.count >= 3 else { return nil }
        let red = Int(components[0] * 255)
        let green = Int(components[1] * 255)
        let blue = Int(components[2] * 255)
        return String(format: "#%02X%02X%02X", red, green, blue)
    }
}

enum DefaultCategoryFactory {
    static func defaultCategories() -> [CategoryModel] {
        [
            makeCategory(
                name: "職務・会社履歴",
                defaultKey: "employment",
                colorHex: "#000000",
                isDefault: true,
                orderIndex: 0,
                displayFieldNames: ["会社名", "部署名"],
                customFields: [
                    (name: "会社名", type: .text, isRequired: true),
                    (name: "法人番号", type: .text, isRequired: false),
                    (name: "証券コード", type: .text, isRequired: false),
                    (name: "支社名", type: .text, isRequired: false),
                    (name: "部署名", type: .text, isRequired: false),
                    (name: "役職", type: .text, isRequired: false),
                    (name: "郵便番号", type: .text, isRequired: false),
                    (name: "都道府県", type: .text, isRequired: false),
                    (name: "市区町村", type: .text, isRequired: false),
                    (name: "残りの住所", type: .text, isRequired: false),
                    (name: "ビル名", type: .text, isRequired: false),
                    (name: "経歴（簡素）", type: .textArea, isRequired: false),
                    (name: "経歴付加情報・アピールポイント", type: .textArea, isRequired: false)
                ]
            ),
            makeCategory(
                name: "学歴",
                defaultKey: "education",
                colorHex: "#007AFF",
                isDefault: true,
                orderIndex: 1,
                displayFieldNames: ["学校区分", "学校名"],
                customFields: [
                    (name: "学校区分", type: .text, isRequired: true),
                    (name: "学校名", type: .text, isRequired: true),
                    (name: "郵便番号", type: .text, isRequired: false),
                    (name: "都道府県", type: .text, isRequired: false),
                    (name: "市区町村", type: .text, isRequired: false),
                    (name: "残りの住所", type: .text, isRequired: false),
                    (name: "ビル名", type: .text, isRequired: false),
                    (name: "学校で学んだ事", type: .textArea, isRequired: false)
                ]
            ),
            makeCategory(
                name: "住まい",
                defaultKey: "residence",
                colorHex: "#34C759",
                isDefault: true,
                orderIndex: 2,
                displayFieldNames: ["住まいタイトル", "都道府県"],
                customFields: [
                    (name: "住まいタイトル", type: .text, isRequired: true),
                    (name: "郵便番号", type: .text, isRequired: false),
                    (name: "都道府県", type: .text, isRequired: false),
                    (name: "市区町村", type: .text, isRequired: false),
                    (name: "残りの住所", type: .text, isRequired: false),
                    (name: "ビル名", type: .text, isRequired: false)
                ]
            ),
            makeCategory(
                name: "世の中の出来事",
                defaultKey: "worldEvents",
                colorHex: "#AF52DE",
                isDefault: true,
                orderIndex: 3,
                displayFieldNames: ["どこで", "出来事"],
                customFields: [
                    (name: "どこで", type: .comboBox, isRequired: true),
                    (name: "出来事", type: .text, isRequired: true)
                ]
            ),
            makeCategory(
                name: "個人の出来事",
                defaultKey: "personalEvents",
                colorHex: "#5AC8FA",
                isDefault: true,
                orderIndex: 4,
                displayFieldNames: ["どこで", "出来事"],
                customFields: [
                    (name: "どこで", type: .comboBox, isRequired: true),
                    (name: "出来事", type: .text, isRequired: true)
                ]
            )
        ]
    }

    static func makeCustomCategory(name: String, color: Color, customFields: [FieldDefinitionModel], orderIndex: Int = 0) -> CategoryModel {
        let orderedCustom = customFields.enumerated().map { index, field in
            field.orderIndex = index
            return field
        }
        let standardFields = standardFieldDefinitions(startIndex: orderedCustom.count)
        return CategoryModel(
            name: name,
            colorHex: color.toHex() ?? "#808080",
            isDefault: false,
            orderIndex: orderIndex,
            fields: orderedCustom + standardFields
        )
    }

    private static func makeCategory(
        name: String,
        defaultKey: String,
        colorHex: String,
        isDefault: Bool,
        orderIndex: Int,
        displayFieldNames: [String],
        customFields: [(name: String, type: FieldType, isRequired: Bool)]
    ) -> CategoryModel {
        let fieldModels = customFields.enumerated().map { index, field in
            FieldDefinitionModel(
                name: field.name,
                type: field.type,
                standardKey: nil,
                isStandard: false,
                isRequired: field.isRequired,
                orderIndex: index
            )
        }
        let standardFields = standardFieldDefinitions(startIndex: fieldModels.count)
        let category = CategoryModel(
            name: name,
            colorHex: colorHex,
            isDefault: isDefault,
            defaultKey: defaultKey,
            orderIndex: orderIndex,
            fields: fieldModels + standardFields
        )
        applyDefaultDisplayFields(to: category, names: displayFieldNames)
        return category
    }

    static func defaultKey(for categoryName: String) -> String? {
        switch categoryName {
        case "職務・会社履歴":
            return "employment"
        case "学歴":
            return "education"
        case "住まい":
            return "residence"
        case "世の中の出来事":
            return "worldEvents"
        case "個人の出来事":
            return "personalEvents"
        default:
            return nil
        }
    }

    static func defaultDisplayFieldNames(for categoryName: String) -> [String] {
        switch categoryName {
        case "学歴":
            return ["学校区分", "学校名"]
        case "職務・会社履歴":
            return ["会社名", "部署名"]
        case "住まい":
            return ["住まいタイトル", "都道府県"]
        case "世の中の出来事":
            return ["どこで", "出来事"]
        case "個人の出来事":
            return ["どこで", "出来事"]
        default:
            return []
        }
    }

    private static func applyDefaultDisplayFields(to category: CategoryModel, names: [String]) {
        guard !names.isEmpty else { return }
        let ids = category.orderedFields()
            .filter { names.contains($0.name) }
            .map { $0.id }
        category.setDisplayFieldIDs(ids)
    }

    private static func standardFieldDefinitions(startIndex: Int) -> [FieldDefinitionModel] {
        StandardFieldKey.allCases.enumerated().map { offset, key in
            FieldDefinitionModel(
                name: key.displayName,
                type: key.type,
                standardKey: key,
                isStandard: true,
                isRequired: isRequiredStandard(key),
                orderIndex: startIndex + offset
            )
        }
    }

    private static func isRequiredStandard(_ key: StandardFieldKey) -> Bool {
        switch key {
        case .startDate, .endDate, .active:
            return true
        case .url, .comment, .tags, .photos:
            return false
        }
    }
}

struct BackupPayload: Codable {
    var createdAt: Date
    var deviceName: String?
    var devicePlatform: String?
    var categories: [BackupCategory]
    var entries: [BackupEntry]
}

struct BackupAppMeta: Codable {
    var didSeedDefaults: Bool
    var lastSeedAt: Date?
    var ownerName: String
    var lastNameKana: String
    var firstNameKana: String
    var lastName: String
    var firstName: String
    var postalCode: String
    var prefecture: String
    var city: String
    var streetAddress: String
    var homePhone: String
    var mobilePhone: String
    var email: String
    var genderRaw: String
    var workSummary: String
    var qualifications: String
    var experienceKnowledge: String
    var selfPR: String
    var profilePhotoData: Data
    var birthDate: Date?
    var bloodTypeRaw: String
    var customFieldTypeOptionsData: Data

    init(
        didSeedDefaults: Bool,
        lastSeedAt: Date?,
        ownerName: String,
        lastNameKana: String = "",
        firstNameKana: String = "",
        lastName: String = "",
        firstName: String = "",
        postalCode: String = "",
        prefecture: String = "",
        city: String = "",
        streetAddress: String = "",
        homePhone: String = "",
        mobilePhone: String = "",
        email: String = "",
        genderRaw: String = Gender.unspecified.rawValue,
        workSummary: String = "",
        qualifications: String = "",
        experienceKnowledge: String = "",
        selfPR: String = "",
        profilePhotoData: Data = Data(),
        birthDate: Date?,
        bloodTypeRaw: String,
        customFieldTypeOptionsData: Data
    ) {
        self.didSeedDefaults = didSeedDefaults
        self.lastSeedAt = lastSeedAt
        self.ownerName = ownerName
        self.lastNameKana = lastNameKana
        self.firstNameKana = firstNameKana
        self.lastName = lastName
        self.firstName = firstName
        self.postalCode = postalCode
        self.prefecture = prefecture
        self.city = city
        self.streetAddress = streetAddress
        self.homePhone = homePhone
        self.mobilePhone = mobilePhone
        self.email = email
        self.genderRaw = genderRaw
        self.workSummary = workSummary
        self.qualifications = qualifications
        self.experienceKnowledge = experienceKnowledge
        self.selfPR = selfPR
        self.profilePhotoData = profilePhotoData
        self.birthDate = birthDate
        self.bloodTypeRaw = bloodTypeRaw
        self.customFieldTypeOptionsData = customFieldTypeOptionsData
    }

    private enum CodingKeys: String, CodingKey {
        case didSeedDefaults
        case lastSeedAt
        case ownerName
        case lastNameKana
        case firstNameKana
        case lastName
        case firstName
        case postalCode
        case prefecture
        case city
        case streetAddress
        case homePhone
        case mobilePhone
        case email
        case genderRaw
        case workSummary
        case qualifications
        case experienceKnowledge
        case selfPR
        case profilePhotoData
        case birthDate
        case bloodTypeRaw
        case customFieldTypeOptionsData
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        didSeedDefaults = try container.decodeIfPresent(Bool.self, forKey: .didSeedDefaults) ?? false
        lastSeedAt = try container.decodeIfPresent(Date.self, forKey: .lastSeedAt)
        ownerName = try container.decodeIfPresent(String.self, forKey: .ownerName) ?? ""
        lastNameKana = try container.decodeIfPresent(String.self, forKey: .lastNameKana) ?? ""
        firstNameKana = try container.decodeIfPresent(String.self, forKey: .firstNameKana) ?? ""
        lastName = try container.decodeIfPresent(String.self, forKey: .lastName) ?? ""
        firstName = try container.decodeIfPresent(String.self, forKey: .firstName) ?? ""
        postalCode = try container.decodeIfPresent(String.self, forKey: .postalCode) ?? ""
        prefecture = try container.decodeIfPresent(String.self, forKey: .prefecture) ?? ""
        city = try container.decodeIfPresent(String.self, forKey: .city) ?? ""
        streetAddress = try container.decodeIfPresent(String.self, forKey: .streetAddress) ?? ""
        homePhone = try container.decodeIfPresent(String.self, forKey: .homePhone) ?? ""
        mobilePhone = try container.decodeIfPresent(String.self, forKey: .mobilePhone) ?? ""
        email = try container.decodeIfPresent(String.self, forKey: .email) ?? ""
        genderRaw = try container.decodeIfPresent(String.self, forKey: .genderRaw) ?? Gender.unspecified.rawValue
        workSummary = try container.decodeIfPresent(String.self, forKey: .workSummary) ?? ""
        qualifications = try container.decodeIfPresent(String.self, forKey: .qualifications) ?? ""
        experienceKnowledge = try container.decodeIfPresent(String.self, forKey: .experienceKnowledge) ?? ""
        selfPR = try container.decodeIfPresent(String.self, forKey: .selfPR) ?? ""
        profilePhotoData = try container.decodeIfPresent(Data.self, forKey: .profilePhotoData) ?? Data()
        birthDate = try container.decodeIfPresent(Date.self, forKey: .birthDate)
        bloodTypeRaw = try container.decodeIfPresent(String.self, forKey: .bloodTypeRaw) ?? BloodType.unknown.rawValue
        customFieldTypeOptionsData = try container.decodeIfPresent(Data.self, forKey: .customFieldTypeOptionsData) ?? Data()
    }
}

struct ExportPackage: Codable {
    var version: Int
    var createdAt: Date
    var appMeta: BackupAppMeta
    var payload: BackupPayload
}

struct BackupCategory: Codable {
    var id: UUID
    var name: String
    var colorHex: String
    var isDefault: Bool
    var defaultKey: String?
    var orderIndex: Int = 0
    var displayFieldIDsData: Data
    var fields: [BackupField]
}

struct BackupField: Codable {
    var id: UUID
    var name: String
    var typeRaw: String
    var standardKeyRaw: String?
    var customTypeName: String?
    var isStandard: Bool
    var isRequired: Bool
    var orderIndex: Int
}

struct BackupEntry: Codable {
    var id: UUID
    var categoryID: UUID?
    var categoryNameSnapshot: String
    var categoryDefaultKeySnapshot: String?
    var dateUnknown: Bool
    var isOngoing: Bool
    var startDate: Date
    var endDate: Date
    var url: String
    var comment: String
    var tags: String
    var photos: String
    var isActive: Bool
    var customValuesData: Data
    var customValuesByNameData: Data
    var photosData: Data
}

enum BackupStore {
    static let automaticBackupSizeLimitBytes = 24 * 1024 * 1024

    enum BackupError: LocalizedError {
        case iCloudUnavailable
        case backupNotFound
        case backupDecodeFailed

        var errorDescription: String? {
            switch self {
            case .iCloudUnavailable:
                return "iCloudが利用できません。iCloud設定をご確認ください。"
            case .backupNotFound:
                return "バックアップが見つかりません。"
            case .backupDecodeFailed:
                return "バックアップの読み込みに失敗しました。"
            }
        }
    }

    static func backup(categories: [CategoryModel], entries: [HistoryEntryModel], in modelContext: ModelContext) throws {
        let deviceID = backupDeviceID()
        let deviceName = backupDeviceName()
        let devicePlatform = backupDevicePlatform()
        let payload = BackupPayload(
            createdAt: Date(),
            deviceName: deviceName,
            devicePlatform: devicePlatform,
            categories: categories.map { category in
                BackupCategory(
                    id: category.id,
                    name: category.name,
                    colorHex: category.colorHex,
                    isDefault: category.isDefault,
                    defaultKey: category.defaultKey,
                    orderIndex: category.orderIndex,
                    displayFieldIDsData: category.displayFieldIDsData,
                    fields: (category.fields ?? []).map { field in
                        BackupField(
                            id: field.id,
                            name: field.name,
                            typeRaw: field.typeRaw,
                            standardKeyRaw: field.standardKeyRaw,
                            customTypeName: field.customTypeName,
                            isStandard: field.isStandard,
                            isRequired: field.isRequired,
                            orderIndex: field.orderIndex
                        )
                    }
                )
            },
            entries: entries.map { entry in
                BackupEntry(
                    id: entry.id,
                    categoryID: entry.category?.id,
                    categoryNameSnapshot: entry.categoryNameSnapshot,
                    categoryDefaultKeySnapshot: entry.categoryDefaultKeySnapshot,
                    dateUnknown: entry.dateUnknown,
                    isOngoing: entry.isOngoing,
                    startDate: entry.startDate,
                    endDate: entry.endDate,
                    url: entry.url,
                    comment: entry.comment,
                    tags: entry.tags,
                    photos: entry.photos,
                    isActive: entry.isActive,
                    customValuesData: entry.customValuesData,
                    customValuesByNameData: entry.customValuesByNameData,
                    photosData: entry.photosData
                )
            }
        )

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted]
        let data = try encoder.encode(payload)

        let snapshot = BackupSnapshot(
            createdAt: payload.createdAt,
            payloadData: data,
            deviceID: deviceID,
            deviceName: deviceName,
            devicePlatform: devicePlatform
        )
        modelContext.insert(snapshot)

        let descriptor = FetchDescriptor<BackupSnapshot>(
            predicate: #Predicate { $0.deviceID == deviceID },
            sortBy: [SortDescriptor(\.createdAt, order: .reverse)]
        )
        let snapshots = (try? modelContext.fetch(descriptor)) ?? []
        for old in snapshots.dropFirst() {
            modelContext.delete(old)
        }

        try modelContext.save()
    }

    static func loadMostRecent(in modelContext: ModelContext) throws -> BackupPayload {
        let descriptor = FetchDescriptor<BackupSnapshot>(sortBy: [SortDescriptor(\.createdAt, order: .reverse)])
        guard let snapshot = try modelContext.fetch(descriptor).first else {
            throw BackupError.backupNotFound
        }
        let data = snapshot.payloadData
        guard let payload = try? JSONDecoder().decode(BackupPayload.self, from: data) else {
            throw BackupError.backupDecodeFailed
        }
        return payload
    }

    static func listSnapshots(in modelContext: ModelContext) throws -> [BackupSnapshot] {
        let descriptor = FetchDescriptor<BackupSnapshot>(sortBy: [SortDescriptor(\.createdAt, order: .reverse)])
        return try modelContext.fetch(descriptor)
    }

    static func loadPayload(for snapshot: BackupSnapshot) throws -> BackupPayload {
        let data = snapshot.payloadData
        guard let payload = try? JSONDecoder().decode(BackupPayload.self, from: data) else {
            throw BackupError.backupDecodeFailed
        }
        return payload
    }

    static func snapshotCount(in modelContext: ModelContext) -> Int {
        let descriptor = FetchDescriptor<BackupSnapshot>()
        return (try? modelContext.fetchCount(descriptor)) ?? 0
    }

    static func latestBackupDate(in modelContext: ModelContext) -> Date? {
        let descriptor = FetchDescriptor<BackupSnapshot>(sortBy: [SortDescriptor(\.createdAt, order: .reverse)])
        return (try? modelContext.fetch(descriptor).first?.createdAt) ?? nil
    }

    static func latestBackupPayload(in modelContext: ModelContext) throws -> BackupPayload {
        try loadMostRecent(in: modelContext)
    }

    static func estimatedPayloadBytes(categories: [CategoryModel], entries: [HistoryEntryModel]) -> Int {
        let categoryBytes = categories.reduce(into: 0) { total, category in
            total += category.name.utf8.count
            total += category.colorHex.utf8.count
            total += category.defaultKey?.utf8.count ?? 0
            total += category.displayFieldIDsData.count
            total += MemoryLayout<UUID>.size
            total += MemoryLayout<Int>.size
            total += 1

            for field in category.fields ?? [] {
                total += field.name.utf8.count
                total += field.typeRaw.utf8.count
                total += field.standardKeyRaw?.utf8.count ?? 0
                total += field.customTypeName?.utf8.count ?? 0
                total += MemoryLayout<UUID>.size
                total += MemoryLayout<Int>.size
                total += 2
            }
        }

        let entryBytes = entries.reduce(into: 0) { total, entry in
            total += MemoryLayout<UUID>.size
            total += entry.categoryNameSnapshot.utf8.count
            total += entry.categoryDefaultKeySnapshot?.utf8.count ?? 0
            total += entry.url.utf8.count
            total += entry.comment.utf8.count
            total += entry.tags.utf8.count
            total += entry.photos.utf8.count
            total += entry.customValuesData.count
            total += entry.customValuesByNameData.count
            total += entry.photosData.count
            total += (entry.category != nil ? MemoryLayout<UUID>.size : 0)
            total += (MemoryLayout<Date>.size * 2)
            total += 3
        }

        return categoryBytes + entryBytes
    }

    private static func backupDeviceName() -> String {
#if os(iOS)
        return UIDevice.current.name
#elseif os(macOS)
        return Host.current().localizedName ?? "Mac"
#else
        return "Unknown"
#endif
    }

    private static func backupDevicePlatform() -> String {
#if os(iOS)
        return "iOS"
#elseif os(macOS)
        return "macOS"
#else
        return "unknown"
#endif
    }

    private static func backupDeviceID() -> String {
        let defaults = UserDefaults.standard
        if let stored = defaults.string(forKey: "backupDeviceID"), !stored.isEmpty {
            return stored
        }
#if os(iOS)
        if let idfv = UIDevice.current.identifierForVendor?.uuidString, !idfv.isEmpty {
            defaults.set(idfv, forKey: "backupDeviceID")
            return idfv
        }
#endif
        let generated = UUID().uuidString
        defaults.set(generated, forKey: "backupDeviceID")
        return generated
    }
}

enum AuditLogStore {
    private static let folderName = "MyHistoryLogs"
    private static let fileName = "default-category-audit.log"

    static func logURL() -> URL? {
        guard let base = try? FileManager.default.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        ) else { return nil }
        let folder = base.appendingPathComponent(folderName, isDirectory: true)
        if !FileManager.default.fileExists(atPath: folder.path) {
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        }
        return folder.appendingPathComponent(fileName)
    }

    static func append(_ line: String) {
        guard let url = logURL() else { return }
        if let data = (line + "\n").data(using: .utf8) {
            if FileManager.default.fileExists(atPath: url.path) {
                if let handle = try? FileHandle(forWritingTo: url) {
                    defer { try? handle.close() }
                    _ = try? handle.seekToEnd()
                    try? handle.write(contentsOf: data)
                }
            } else {
                try? data.write(to: url, options: [.atomic])
            }
        }
    }

    static func readText() -> String? {
        guard let url = logURL(),
              let data = try? Data(contentsOf: url),
              let text = String(data: data, encoding: .utf8) else {
            return nil
        }
        return text
    }
}
