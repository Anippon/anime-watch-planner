#!/usr/bin/env python3
"""Fail closed on absent, empty, skipped or failed critical tests."""
import argparse
import xml.etree.ElementTree as ET
from pathlib import Path


def verify(path: Path, minimum: int) -> int:
    root = ET.parse(path).getroot()
    cases = list(root.iter('testcase'))
    if len(cases) < minimum:
        raise ValueError(f'{path}: only {len(cases)} cases, expected at least {minimum}')
    for case in cases:
        if any(case.find(tag) is not None for tag in ('failure', 'error', 'skipped')):
            raise ValueError(f'{path}: critical test did not pass: {case.get("name")}')
    for suite in root.iter():
        if suite.tag in ('testsuite','testsuites'):
            for key in ('failures','errors','skipped','disabled'):
                if int(suite.get(key,'0')) != 0:
                    raise ValueError(f'{path}: {key}={suite.get(key)}')
    return len(cases)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('report',type=Path)
    parser.add_argument('--minimum',type=int,required=True)
    args=parser.parse_args()
    if args.minimum<1: parser.error('minimum must be >=1')
    try:
        count=verify(args.report,args.minimum)
    except (OSError,ET.ParseError,ValueError) as exc:
        parser.exit(1,f'QA BLOCKED: {exc}\n')
    print(f'QA PASS: {count} critical tests in {args.report}')
