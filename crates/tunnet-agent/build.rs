fn main() {
    // The embedding app owns the TUN device and its routes on these targets.
    println!("cargo:rustc-check-cfg=cfg(host_tun)");
    if matches!(
        std::env::var("CARGO_CFG_TARGET_OS").as_deref(),
        Ok("android" | "ios")
    ) {
        println!("cargo:rustc-cfg=host_tun");
    }

    let proto_dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../proto");
    let proto = proto_dir.join("tunnet/agent.proto");
    println!("cargo:rerun-if-changed={}", proto.display());

    let fds = protox::compile([&proto], [&proto_dir]).expect("compile tunnet.agent proto");
    prost_build::Config::new()
        .compile_fds(fds)
        .expect("generate prost bindings");
}
