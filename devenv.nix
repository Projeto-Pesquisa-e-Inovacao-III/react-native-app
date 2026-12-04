{ pkgs, config, inputs, ... }:

{
  languages.javascript = {
    enable = true;
    npm.enable = true;
  };

  languages.java = {
    enable = true;
    jdk.package = pkgs.jdk17;
  };

  android = {
    enable = true;
    platforms.version = [ "34" "35" "36" "37" ];
    buildTools.version = [ "34.0.0" "35.0.0" "36.0.0" "37.0.0" ];
    cmake.version = [ "3.31.6" ];
    ndk = {
      enable = true;
      version = [ "27.1.12297006" ];
    };
  };

  packages = with pkgs; [
    android-tools
    zlib
    eas-cli
  ];

  env.NIX_LD = pkgs.lib.fileContents "${pkgs.stdenv.cc}/nix-support/dynamic-linker";

  enterShell = pkgs.lib.mkAfter ''
    if [ -f android/local.properties ]; then
      ${pkgs.gnused}/bin/sed -i '/^ndk\.dir=/d' android/local.properties
    fi
  '';
}