import Foundation
import Security

/// Wraps the agent's state key with a P-256 key that never leaves the Secure
/// Enclave.
enum EnclaveSealer {
    private static let tag = Data("io.tunnet.state-wrap".utf8)
    private static let algorithm = SecKeyAlgorithm.eciesEncryptionCofactorVariableIVX963SHA256AESGCM

    enum Failure: Int32, Error {
        case keyUnavailable = 1
        case ciphertextInvalid = 3
        case decryptFailed = 4
        case operationFailed = 5
    }

    static func wrap(_ plaintext: Data) throws -> Data {
        guard let publicKey = SecKeyCopyPublicKey(try privateKey(creating: true)) else {
            throw Failure.operationFailed
        }
        guard let wrapped = SecKeyCreateEncryptedData(publicKey, algorithm, plaintext as CFData, nil) else {
            throw Failure.operationFailed
        }
        return wrapped as Data
    }

    static func unwrap(_ wrapped: Data) throws -> Data {
        let key = try privateKey(creating: false)
        var error: Unmanaged<CFError>?
        guard let plaintext = SecKeyCreateDecryptedData(key, algorithm, wrapped as CFData, &error) else {
            let code = error.map { CFErrorGetCode($0.takeRetainedValue()) }
            throw code == Int(errSecParam) ? Failure.ciphertextInvalid : Failure.decryptFailed
        }
        return plaintext as Data
    }

    private static func privateKey(creating: Bool) throws -> SecKey {
        let query: [CFString: Any] = [
            kSecClass: kSecClassKey,
            kSecAttrApplicationTag: tag,
            kSecAttrKeyType: kSecAttrKeyTypeECSECPrimeRandom,
            kSecReturnRef: true,
        ]
        var found: CFTypeRef?
        switch SecItemCopyMatching(query as CFDictionary, &found) {
        case errSecSuccess:
            // The query asks for a key reference, so this is a SecKey.
            return found as! SecKey
        case errSecItemNotFound where creating:
            return try createKey()
        default:
            throw Failure.keyUnavailable
        }
    }

    private static func createKey() throws -> SecKey {
        // After first unlock, so an on-demand restart can unseal state while
        // the phone is locked.
        guard let access = SecAccessControlCreateWithFlags(
            nil,
            kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            .privateKeyUsage,
            nil
        ) else {
            throw Failure.operationFailed
        }
        let attributes: [CFString: Any] = [
            kSecAttrKeyType: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrKeySizeInBits: 256,
            kSecAttrTokenID: kSecAttrTokenIDSecureEnclave,
            kSecPrivateKeyAttrs: [
                kSecAttrIsPermanent: true,
                kSecAttrApplicationTag: tag,
                kSecAttrAccessControl: access,
            ] as [CFString: Any],
        ]
        guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, nil) else {
            throw Failure.keyUnavailable
        }
        return key
    }
}
