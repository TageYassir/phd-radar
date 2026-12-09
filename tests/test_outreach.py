from pathlib import Path
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from backend.api import app
from backend import outreach_service

client = TestClient(app)


def test_outreach_html_route_and_modules_exist():
    root = Path(__file__).resolve().parents[1]
    assert (root / "outreach.html").exists()
    for mod in [
        "app.js",
        "state.js",
        "gmail.js",
        "analyzer.js",
        "tracker.js",
        "email_composer.js",
        "letters.js",
        "cv_builder.js",
        "profile.js",
    ]:
        assert (root / "frontend" / "outreach" / mod).exists()

    res = client.get("/outreach")
    assert res.status_code == 200
    assert "PhD Outreach" in res.text


def test_outreach_workspace_persistence(tmp_path, monkeypatch):
    monkeypatch.setattr(outreach_service, "DATA_DIR", tmp_path)
    monkeypatch.setattr(
        outreach_service, "WORKSPACE_FILE", tmp_path / "outreach_workspace.json"
    )

    assert client.get("/api/outreach/workspace").json() == {}

    payload = {
        "profile": {"fullName": "Yassir Tagemouati"},
        "contacts": [{"name": "Alonso", "email": "alonso@inf.ethz.ch"}],
    }
    put_res = client.put("/api/outreach/workspace", json=payload)
    assert put_res.status_code == 200
    assert put_res.json()["ok"] is True

    get_res = client.get("/api/outreach/workspace").json()
    assert get_res["profile"]["fullName"] == "Yassir Tagemouati"
    assert len(get_res["contacts"]) == 1


def test_outreach_analyze_endpoint():
    mock_json = """```json
    {
      "contact_type": "Professor",
      "phd_type": "Full Tuition",
      "recommended_template": "prof_scholarship",
      "cv_track": "systems",
      "doc_type": "motivation",
      "name": "Alonso",
      "email": "alonso@inf.ethz.ch",
      "university": "ETH Zurich",
      "department": "Systems Group",
      "field": "Distributed Data Systems",
      "term": "Fall 2027",
      "extra_context": "ESKAS",
      "key_requirements_summary": "Strong background in distributed systems."
    }
    ```"""
    with patch("backend.outreach_service.call_llm", new=MagicMock(return_value=mock_json)):
        res = client.post(
            "/api/outreach/analyze",
            json={"text": "PhD position at ETH Zurich Systems Group with Prof. Alonso."},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["university"] == "ETH Zurich"
    assert data["cv_track"] == "systems"


def test_outreach_email_document_and_cv_endpoints():
    profile = {
        "fullName": "Yassir Tagemouati",
        "degree": "Big Data Engineering Student",
        "institution": "UEMF",
        "grad": "July 2027",
        "shortSummary": "cloud data lakehouses and Spark",
        "detailedBg": "Smartovate Azure Medallion internship",
    }

    with patch(
        "backend.outreach_service.call_llm",
        new=MagicMock(return_value="Generated academic output."),
    ):
        r_align = client.post(
            "/api/outreach/email/align",
            json={
                "profile": profile,
                "university": "EPFL",
                "department": "DIAS Lab",
                "field": "Scalable Data Management",
            },
        )
        assert r_align.status_code == 200
        assert r_align.json()["sentence"] == "Generated academic output."

        r_doc = client.post(
            "/api/outreach/document",
            json={
                "profile": profile,
                "doc_type": "motivation",
                "language": "English",
                "university": "EPFL",
            },
        )
        assert r_doc.status_code == 200
        assert "Generated academic output." in r_doc.json()["text"]

        r_cv = client.post(
            "/api/outreach/cv/tailor",
            json={
                "profile": profile,
                "language": "fr",
                "target_desc": "Distributed database systems research",
            },
        )
        assert r_cv.status_code == 200
        assert r_cv.json()["summary"] == "Generated academic output."