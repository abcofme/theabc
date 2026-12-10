import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from deploy.approved_release import approved_images, select_images


class ApprovedReleaseTests(unittest.TestCase):
    def test_only_exact_commit_and_immutable_images_are_accepted(self):
        record = {'revision': 'a'*40, 'backendImage': 'sha256:'+'1'*64, 'webImage': 'sha256:'+'2'*64}
        self.assertIsNone(approved_images('b'*40, record))
        self.assertEqual(approved_images('a'*40, record), [record['backendImage'],record['webImage']])
        with self.assertRaises(ValueError): approved_images('a'*40, {**record, 'webImage': 'latest'})
        with self.assertRaises(ValueError): approved_images('a'*40, {**record, 'command': 'bad'})

    def test_missing_marker_keeps_normal_build_and_images_are_validated_before_tagging(self):
        with tempfile.TemporaryDirectory() as tmp:
            marker=Path(tmp)/'approval.json'
            self.assertEqual(select_images('a'*40, marker),'--build')
            record={'revision':'a'*40,'backendImage':'sha256:'+'1'*64,'webImage':'sha256:'+'2'*64}
            marker.write_text(json.dumps(record))
            calls=[]
            def command(args):
                calls.append(args)
                return json.dumps([{'Id':args[-1]}]).encode()
            with patch.object(Path,'lstat',return_value=SimpleNamespace(st_uid=0,st_mode=0o100600)):
                self.assertEqual(select_images('a'*40, marker, command),'--no-build')
            self.assertEqual([c[1] for c in calls],['image','image','tag','tag'])
            with patch.object(Path,'lstat',return_value=SimpleNamespace(st_uid=1,st_mode=0o100600)):
                with self.assertRaises(ValueError):select_images('a'*40, marker, command)


if __name__=='__main__':unittest.main()
