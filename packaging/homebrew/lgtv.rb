# Template for Formula/lgtv.rb in avitaliano/homebrew-tap.
# The release workflow fills in __VERSION__ and __SHA256__ and pushes it to the tap.
class Lgtv < Formula
  desc "Command-line remote for LG webOS TVs"
  homepage "https://github.com/avitaliano/lgtv-cli"
  url "https://github.com/avitaliano/lgtv-cli/releases/download/v__VERSION__/lgtv-cli-__VERSION__.tgz"
  sha256 "__SHA256__"
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_equal version.to_s, shell_output("#{bin}/lgtv --version").strip
    assert_match "not set up yet", shell_output("LGTV_CONFIG=#{testpath}/none.json #{bin}/lgtv status 2>&1", 1)
  end
end
