import importlib.util
import tempfile
import unittest
from pathlib import Path

spec=importlib.util.spec_from_file_location('gate',Path(__file__).resolve().parent.parent/'scripts/check-qa-junit.py')
gate=importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)

class GateTests(unittest.TestCase):
    def check(self,xml,minimum=1):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'report.xml'
            if xml is not None: path.write_text(xml)
            return gate.verify(path,minimum)
    def test_pass(self):
        self.assertEqual(self.check('<testsuites><testsuite failures="0"><testcase name="ok"/></testsuite></testsuites>'),1)
    def test_missing(self):
        with self.assertRaises(OSError): self.check(None)
    def test_empty(self):
        with self.assertRaises(ValueError): self.check('<testsuite/>')
    def test_insufficient(self):
        with self.assertRaises(ValueError): self.check('<testsuite><testcase/></testsuite>',2)
    def test_no_skips_or_failures(self):
        for tag in ('skipped','failure','error'):
            with self.subTest(tag=tag),self.assertRaises(ValueError): self.check(f'<testsuite><testcase><{tag}/></testcase></testsuite>')
        with self.assertRaises(ValueError): self.check('<testsuite failures="1"><testcase/></testsuite>')

if __name__=='__main__': unittest.main()
