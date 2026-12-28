import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.interfaces.RSAPublicKey;
import java.util.HexFormat;

// Same X509Certificate checks as Expo Android's CertificateChain.
class VerifyOtaCertificate {
  static X509Certificate read(String path) throws Exception {
    try (var input = Files.newInputStream(Path.of(path))) {
      return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(input);
    }
  }
  static X509Certificate verify(String path) throws Exception {
    var cert = read(path);
    cert.checkValidity();
    if (!cert.getIssuerX500Principal().equals(cert.getSubjectX500Principal())) {
      throw new IllegalArgumentException("OTA certificate is not self-issued");
    }
    cert.verify(cert.getPublicKey());
    var usage = cert.getKeyUsage();
    var extended = cert.getExtendedKeyUsage();
    if (usage == null || usage.length == 0 || !usage[0] || extended == null ||
        !extended.contains("1.3.6.1.5.5.7.3.3")) {
      throw new IllegalArgumentException("Expo requires X509v3 Digital Signature + Extended Key Usage Code Signing");
    }
    if (cert.getBasicConstraints() != -1 || !(cert.getPublicKey() instanceof RSAPublicKey rsa) ||
        rsa.getModulus().bitLength() < 2048) {
      throw new IllegalArgumentException("Expected RSA 2048+ non-CA code-signing certificate");
    }
    return cert;
  }
  public static void main(String[] args) throws Exception {
    if (args.length < 1 || args.length > 2) throw new IllegalArgumentException("usage: VerifyOtaCertificate.java cert.pem [expected.pem]");
    var cert = verify(args[0]);
    if (args.length == 2 && !MessageDigest.isEqual(cert.getEncoded(), verify(args[1]).getEncoded())) {
      throw new IllegalArgumentException("Embedded OTA certificate differs from the expected public certificate");
    }
    System.out.println("OK [ota-cert-android-profile]: " + HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded())));
  }
}
