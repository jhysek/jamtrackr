"""Offline checks for publishing commands and pitch generation; no source library needed."""
import importlib.util
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch
import wave

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


upload = load('upload-vsco')
generate = load('generate-vsco')


class VSCOTests(unittest.TestCase):
    def test_upload_filter(self):
        for path in ['Strings/Solo Violin/note_C#4.wav', 'Brass/F Horn/hit.WAV']:
            self.assertIsNone(re.search(upload.EXCLUDE, path))
        for path in ['.git/objects/pack/test', '.git/example.wav', 'nested/.git/test.wav', 'README.md', 'archive.zip', 'gong.mp3']:
            self.assertIsNotNone(re.search(upload.EXCLUDE, path), path)

    def test_upload_dry_run_never_changes_iam_cors_or_uploads_license(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)
            (source / 'note_C#4.wav').write_bytes(b'RIFF')
            (source / 'LICENSE').write_text('CC0')
            with patch('sys.argv', ['upload-vsco.py', '--source', directory, '--dry-run']), patch.object(upload.shutil, 'which', return_value='gcloud'), patch.object(upload, 'run') as run:
                upload.main()
            self.assertEqual(run.call_count, 1)
            args = run.call_args.args
            self.assertIn('--dry-run', args)
            self.assertIn('--no-clobber', args)
            self.assertNotIn('--delete-unmatched-destination-objects', args)
            self.assertIn('gs://jamtrackr-samples/vsco/v1', args)

    def test_configure_dry_run_has_no_cloud_side_effects(self):
        with patch('sys.argv', ['upload-vsco.py', '--configure-bucket', '--dry-run']), patch.object(upload.shutil, 'which', return_value='gcloud'), patch.object(upload, 'run') as run:
            upload.main()
        run.assert_not_called()

    def test_configure_adds_binding_and_applies_valid_cors(self):
        configs = []

        def capture(*args):
            for argument in args:
                if argument.startswith('--cors-file='):
                    configs.append(json.loads(Path(argument.split('=', 1)[1]).read_text()))

        with patch('sys.argv', ['upload-vsco.py', '--configure-bucket']), patch.object(upload.shutil, 'which', return_value='gcloud'), patch.object(upload, 'run', side_effect=capture) as run:
            upload.main()
        self.assertEqual(run.call_count, 2)
        self.assertIn('add-iam-policy-binding', run.call_args_list[0].args)
        self.assertEqual(configs, [upload.CORS])

    def test_wav_duration_from_pcm_metadata(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'note.wav'
            with wave.open(str(path), 'wb') as stream:
                stream.setnchannels(1)
                stream.setsampwidth(2)
                stream.setframerate(8000)
                stream.writeframes(b'\0' * 16000)
            self.assertEqual(generate.wav_metadata(path), (1.0, None))

    def test_named_pitch_handles_sharps_flats_and_round_robins(self):
        self.assertEqual(generate.named_note('Violin_C#4_v1_rr2.wav'), 61)
        self.assertEqual(generate.named_note('Violin_Bb3_v1.wav'), 58)
        self.assertIsNone(generate.named_note('Rode_Man3Open_25.wav'))


if __name__ == '__main__':
    unittest.main()
