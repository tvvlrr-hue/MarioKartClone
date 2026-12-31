#!/usr/bin/env python3
"""Safe checkpoints and rollback for AI-assisted work. Python 3.9+, git only.

  python tools/gsp_git.py checkpoint before-boat-physics   save the working folder as it is now
  python tools/gsp_git.py rollback                         show what a rollback would change (changes nothing)
  python tools/gsp_git.py rollback --yes --reason "..."    save a rescue copy, then go back
  python tools/gsp_git.py green --verdict Build/Verification_Temp/verdict.json
  python tools/gsp_git.py list | prune --keep 20

Promises, each covered by tests/test_tools.py:
  * Your branch, your commits and your staged changes are never touched. Checkpoints live under refs/gsp/.
  * Rollback always saves a full rescue copy first, including new files and binaries.
  * Files that look like secrets are never stored, never changed and never deleted. Ignored files likewise.
  * AI_HANDOFF_STATE.md and CHANGELOG.md keep their newest text, so failure notes survive.
"""
import argparse, datetime, fnmatch, json, os, re, subprocess, sys, tempfile
from pathlib import Path

SECRET_NAMES = [".env", ".env.*", "*.pem", "*.pfx", "*.p12", "*.key", "*.jks", "*.keystore", "*.mobileprovision",
                "id_rsa*", "id_dsa*", "id_ecdsa*", "id_ed25519*", "credentials*.json", "service-account*.json",
                "service_account*.json", "secrets.*", ".npmrc", ".pypirc", ".netrc"]
SECRET_OK = [".env.example", ".env.sample", ".env.template", "*.pub"]
SECRET_TEXT = re.compile(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{36,}\b"
                         rb"|\bxox[abprs]-[A-Za-z0-9-]{20,}|\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}|\bAIza[0-9A-Za-z_-]{35}\b")
NOTES = {"AI_HANDOFF_STATE.md", "CHANGELOG.md"}


def git(*args, env=None, check=True, text=True):
    e = dict(os.environ, **(env or {}))
    r = subprocess.run(["git", "-c", "core.quotepath=off", *args], capture_output=True, env=e)
    if check and r.returncode:
        sys.exit(f"git {' '.join(args[:3])} failed: {r.stderr.decode(errors='replace').strip()}")
    return r.stdout.decode("utf-8", "surrogateescape").strip("\n") if text else r.stdout


def zlist(raw):
    return [p.decode("utf-8", "surrogateescape") for p in raw.split(b"\0") if p]


def is_secret(path):
    name = os.path.basename(path)
    if any(fnmatch.fnmatch(name, p) for p in SECRET_OK):
        return False
    if any(fnmatch.fnmatch(name.lower(), p) for p in SECRET_NAMES):
        return True
    try:
        if os.path.isfile(path) and os.path.getsize(path) < 1_000_000:
            return bool(SECRET_TEXT.search(Path(path).read_bytes()))
    except OSError:
        pass
    return False


def snapshot(kind, name, message, max_mb):
    """Store the working folder as a commit object without touching HEAD, the index or any branch."""
    files = zlist(git("ls-files", "-z", "--cached", "--others", "--exclude-standard", text=False))
    skipped = {}
    for f in dict.fromkeys(files):
        if is_secret(f):
            skipped[f] = "looks like a secret"
        elif os.path.isfile(f) and os.path.getsize(f) > max_mb * 1_048_576:
            skipped[f] = f"larger than {max_mb} MB"
    keep = [f for f in dict.fromkeys(files) if f not in skipped and os.path.lexists(f)]
    with tempfile.TemporaryDirectory() as d:
        env = {"GIT_INDEX_FILE": os.path.join(d, "index")}
        git("read-tree", "--empty", env=env)
        if keep:
            r = subprocess.run(["git", "-c", "core.safecrlf=false", "add", "--pathspec-from-file=-", "--pathspec-file-nul"],
                               input=b"\0".join((":(literal)" + f).encode("utf-8", "surrogateescape") for f in keep),
                               env=dict(os.environ, **env), capture_output=True)
            if r.returncode:
                sys.exit("could not store files: " + r.stderr.decode(errors="replace"))
        tree = git("write-tree", env=env)
    parent = git("rev-parse", "-q", "--verify", "HEAD", check=False)
    commit = git("-c", "user.name=gsp", "-c", "user.email=gsp@localhost", "commit-tree", tree,
                 *(["-p", parent] if parent else []), "-m", message)
    ref = f"refs/gsp/{kind}/{worktree()}/{name}"
    git("update-ref", "--create-reflog", ref, commit)
    return ref, commit, skipped


def worktree():
    return re.sub(r"[^\w.-]+", "-", os.path.basename(git("rev-parse", "--show-toplevel"))).strip(".-") or "main"


def stamp():
    return datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")[:-3]


def refs(kind="", mine=True):
    base = f"refs/gsp/{kind}" + (f"/{worktree()}" if kind and mine else "")
    out = git("for-each-ref", "--sort=-committerdate", "--sort=-refname", "--format=%(refname)%09%(committerdate:iso)%09%(subject)", base)
    rows = [l.split("\t") for l in out.splitlines() if l]
    return sorted(rows, key=lambda r: r[0].rsplit("/", 1)[-1], reverse=True)


def show_skipped(skipped):
    for f, why in skipped.items():
        print(f"  not stored, left alone: {f} ({why})")


def cmd_checkpoint(a):
    slug = re.sub(r"[^a-z0-9]+", "-", a.name.lower()).strip("-") or "work"
    ref, commit, skipped = snapshot("checkpoint", f"{stamp()}-{slug}", f"checkpoint: {a.name} [unverified]", a.max_mb)
    print(f"Saved checkpoint {ref.split('/')[-1]} ({commit[:10]}). Your branch was not changed.")
    show_skipped(skipped)


def resolve(to):
    if to:
        for kind in ("checkpoint", "green", "rescue"):
            for r in refs(kind):
                if r[0].endswith("/" + to) or r[0] == to:
                    return r[0]
        if git("rev-parse", "-q", "--verify", to + "^{commit}", check=False):
            return to
        sys.exit(f"'{to}' is not a checkpoint or commit. Run: python tools/gsp_git.py list")
    rows = refs("checkpoint")
    if not rows:
        sys.exit("No checkpoint saved yet, so there is nothing to go back to. Nothing was changed.")
    return rows[0][0]


def cmd_rollback(a):
    target = resolve(a.to)
    label = target.split("/")[-1]
    rescue, _, skipped = snapshot("rescue", stamp(), f"rescue copy before going back to {label}", a.max_mb)
    raw = zlist(git("diff", "--no-renames", "--name-status", "-z", target, rescue, text=False))
    changes = list(zip(raw[0::2], raw[1::2]))
    if not a.include_notes:
        changes = [(s, p) for s, p in changes if os.path.basename(p) not in NOTES]
    # A path that is a secret, or was skipped for size, is not in the rescue copy, so it must not be touched.
    changes = [(s, p) for s, p in changes if p not in skipped]
    remove = [p for s, p in changes if s == "A"]
    restore = [p for s, p in changes if s != "A"]
    if not changes:
        git("update-ref", "-d", rescue)
        print(f"Already identical to {label}. Nothing to do.")
        return
    print(f"Going back to {label}:")
    for p in restore:
        print(f"  restore  {p}")
    for p in remove:
        print(f"  remove   {p}   (made after the checkpoint)")
    show_skipped(skipped)
    if not a.yes:
        git("update-ref", "-d", rescue)
        print("\nPreview only, nothing was changed. Run again with --yes to do it.")
        return
    if restore:
        r = subprocess.run(["git", "restore", f"--source={target}", "--worktree", "--pathspec-from-file=-", "--pathspec-file-nul"],
                           input=b"\0".join((":(literal)" + f).encode("utf-8", "surrogateescape") for f in restore),
                           capture_output=True, cwd=".")
        if r.returncode:
            sys.exit("Restore failed; your work is safe in " + rescue + "\n" + r.stderr.decode(errors="replace"))
    for p in remove:
        try:
            os.unlink(p)
            d = os.path.dirname(p)
            while d and not os.listdir(d):
                os.rmdir(d)
                d = os.path.dirname(d)
        except FileNotFoundError:
            pass
    if a.reason and os.path.exists("AI_HANDOFF_STATE.md"):
        with open("AI_HANDOFF_STATE.md", "a", encoding="utf-8") as f:
            f.write(f"\n- [ROLLED BACK {datetime.date.today()}] to `{label}`: {a.reason} (rescue copy: `{rescue.split('/')[-1]}`)\n")
    print(f"\nDone. Everything from before the rollback is in rescue copy {rescue.split('/')[-1]}.")
    print(f"To undo: python tools/gsp_git.py rollback --to {rescue.split('/')[-1]} --yes")


def cmd_green(a):
    v = Path(a.verdict)
    if not v.is_file():
        sys.exit(f"No verdict at {v}. Run tools/verify_gate.py first. Not marked green.")
    data = json.loads(v.read_text(encoding="utf-8"))
    if data.get("verdict") not in ("PASS", "PASS_WITH_GAPS"):
        sys.exit(f"Verdict is {data.get('verdict')}. Not marked green.")
    when, skip = v.stat().st_mtime, {v.resolve()}
    newer = [f for f in zlist(git("ls-files", "-z", "--cached", "--others", "--exclude-standard", text=False))
             if os.path.isfile(f) and Path(f).resolve() not in skip and Path(f).resolve().parent != v.resolve().parent
             and os.path.basename(f) not in NOTES and os.path.getmtime(f) > when + 1]
    if newer:
        sys.exit("These files changed after the test ran, so the verdict is out of date: " + ", ".join(newer[:8]) + "\nTest again. Not marked green.")
    ref, commit, skipped = snapshot("green", stamp(), f"green: {data['verdict']} {data.get('scenario', '')}".strip(), a.max_mb)
    print(f"Marked green: {ref.split('/')[-1]} ({data['verdict']}, {commit[:10]})")
    show_skipped(skipped)


def cmd_list(a):
    for kind in ("checkpoint", "green", "rescue"):
        rows = refs(kind)
        print(f"{kind}: {len(rows)}")
        for r in rows[:a.limit]:
            print(f"  {r[0].split('/')[-1]}  {r[2]}")


def cmd_prune(a):
    n = 0
    for kind in ("checkpoint", "green"):
        for r in refs(kind)[a.keep:]:
            git("update-ref", "-d", r[0])
            n += 1
    print(f"Removed {n} old entries. Rescue copies are never removed automatically.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--max-mb", type=int, default=200, help="skip files larger than this (default 200)")
    s = p.add_subparsers(dest="cmd", required=True)
    c = s.add_parser("checkpoint"); c.add_argument("name"); c.set_defaults(fn=cmd_checkpoint)
    c = s.add_parser("rollback"); c.add_argument("--to"); c.add_argument("--yes", action="store_true")
    c.add_argument("--reason"); c.add_argument("--include-notes", action="store_true"); c.set_defaults(fn=cmd_rollback)
    c = s.add_parser("green"); c.add_argument("--verdict", required=True); c.set_defaults(fn=cmd_green)
    c = s.add_parser("list"); c.add_argument("--limit", type=int, default=10); c.set_defaults(fn=cmd_list)
    c = s.add_parser("prune"); c.add_argument("--keep", type=int, default=20); c.set_defaults(fn=cmd_prune)
    a = p.parse_args()
    top = git("rev-parse", "--show-toplevel", check=False)
    if not top:
        sys.exit("This folder is not a git repository. Run: git init")
    if a.cmd == "green":
        a.verdict = os.path.abspath(a.verdict)
    os.chdir(top)
    a.fn(a)


if __name__ == "__main__":
    main()
