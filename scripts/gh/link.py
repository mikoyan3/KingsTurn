# /// script
# requires-python = ">=3.13"
# ///
"""Create task-graph edges with GitHub's native relationships.

uv run scripts/gh/link.py sub <parent> <child>          # child becomes a sub-issue of parent
uv run scripts/gh/link.py blocked-by <issue> <blocker>  # issue is blocked by blocker
"""

from __future__ import annotations

import argparse

from _gh import database_id, gh, repo


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    commands = parser.add_subparsers(dest="command", required=True)
    sub_issue = commands.add_parser("sub", help="make CHILD a sub-issue of PARENT")
    sub_issue.add_argument("parent", type=int)
    sub_issue.add_argument("child", type=int)
    blocking = commands.add_parser("blocked-by", help="mark ISSUE as blocked by BLOCKER")
    blocking.add_argument("issue", type=int)
    blocking.add_argument("blocker", type=int)
    args = parser.parse_args()

    if args.command == "sub":
        gh(
            "api",
            "--method",
            "POST",
            f"repos/{repo()}/issues/{args.parent}/sub_issues",
            "-F",
            f"sub_issue_id={database_id(args.child)}",
        )
        print(f"#{args.child} is now a sub-issue of #{args.parent}")
    else:
        if args.issue == args.blocker:
            raise SystemExit(
                f"error: an issue cannot block itself; got #{args.issue} as ISSUE and BLOCKER"
            )
        gh(
            "api",
            "--method",
            "POST",
            f"repos/{repo()}/issues/{args.issue}/dependencies/blocked_by",
            "-F",
            f"issue_id={database_id(args.blocker)}",
        )
        print(f"#{args.issue} is now blocked by #{args.blocker}")


if __name__ == "__main__":
    main()
