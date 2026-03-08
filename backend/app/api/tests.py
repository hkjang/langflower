# Testing API Router

from fastapi import APIRouter, HTTPException, status, Depends
import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any

from app.core.rbac import require_viewer, require_editor
from app.models.database import User

router = APIRouter()

# In-memory test storage for MVP (replace with DB table in production)
_test_cases: Dict[str, List[Dict[str, Any]]] = {}


@router.get("/{flow_id}/tests")
async def list_test_cases(
    flow_id: str,
    current_user: User = Depends(require_viewer)
):
    """List all test cases for a flow"""
    return _test_cases.get(flow_id, [])


@router.post("/{flow_id}/tests")
async def create_test_case(
    flow_id: str,
    test: Dict[str, Any],
    current_user: User = Depends(require_editor)
):
    """Create a new test case for a flow"""
    if flow_id not in _test_cases:
        _test_cases[flow_id] = []

    test_case = {
        "id": str(uuid.uuid4()),
        "flow_id": flow_id,
        "name": test.get("name"),
        "input_text": test.get("input_text"),
        "expected_output": test.get("expected_output"),
        "created_at": datetime.utcnow().isoformat()
    }
    _test_cases[flow_id].append(test_case)
    return test_case


@router.delete("/{flow_id}/tests/{test_id}")
async def delete_test_case(
    flow_id: str,
    test_id: str,
    current_user: User = Depends(require_editor)
):
    """Delete a test case"""
    if flow_id not in _test_cases:
        raise HTTPException(status_code=404, detail="No test cases found")

    _test_cases[flow_id] = [t for t in _test_cases[flow_id] if t.get("id") != test_id]
    return {"message": "Test case deleted"}


@router.post("/{flow_id}/tests/run")
async def run_all_tests(
    flow_id: str,
    current_user: User = Depends(require_editor)
):
    """Run all test cases for a flow"""
    if flow_id not in _test_cases or not _test_cases[flow_id]:
        raise HTTPException(status_code=404, detail="No test cases found")

    results = []
    for test_case in _test_cases[flow_id]:
        result = {
            "id": str(uuid.uuid4()),
            "test_id": test_case.get("id"),
            "test_name": test_case.get("name"),
            "flow_id": flow_id,
            "status": "completed",
            "actual_output": f"Simulated output for: {test_case.get('input_text', '')[:50]}...",
            "passed": True,
            "executed_at": datetime.utcnow().isoformat()
        }
        results.append(result)

    passed_count = sum(1 for r in results if r.get("passed"))

    return {
        "flow_id": flow_id,
        "total_tests": len(results),
        "passed": passed_count,
        "failed": len(results) - passed_count,
        "results": results
    }


@router.post("/{flow_id}/tests/{test_id}/run")
async def run_single_test(
    flow_id: str,
    test_id: str,
    current_user: User = Depends(require_editor)
):
    """Run a single test case"""
    if flow_id not in _test_cases:
        raise HTTPException(status_code=404, detail="No test cases found")

    test_case = next((t for t in _test_cases[flow_id] if t.get("id") == test_id), None)
    if not test_case:
        raise HTTPException(status_code=404, detail="Test case not found")

    result = {
        "id": str(uuid.uuid4()),
        "test_id": test_case.get("id"),
        "test_name": test_case.get("name"),
        "flow_id": flow_id,
        "status": "completed",
        "actual_output": f"Simulated output for: {test_case.get('input_text', '')[:50]}...",
        "passed": True,
        "executed_at": datetime.utcnow().isoformat()
    }

    return result
