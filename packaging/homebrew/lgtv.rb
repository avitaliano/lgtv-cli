# Template for Formula/lgtv.rb in the avitaliano/homebrew-tap repo.
# On each release, update url and sha256 (shasum -a 256 lgtv-cli-X.Y.Z.tgz).
class Lgtv < Formula
  desc "Command-line remote for LG webOS TVs"
  homepage "https://github.com/avitaliano/lgtv-cli"
  url "https://github.com/avitaliano/lgtv-cli/releases/download/v0.1.0/lgtv-cli-0.1.0.tgz"
  sha256 "REPLACE_WITH_SHA256"
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_match "remote control for LG webOS TVs", shell_output("#{bin}/lgtv help")
    assert_match "not set up yet", shell_output("LGTV_CONFIG=#{testpath}/none.json #{bin}/lgtv status 2>&1", 1)
  end
end
